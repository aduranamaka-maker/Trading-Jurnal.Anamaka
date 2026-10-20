// Follow this setup guide to integrate the Deno Edge Runtime with Supabase:
// https://supabase.com/docs/guides/functions

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface MT5EventPayload {
  idempotency_key: string;
  event_type: "ORDER_OPEN" | "POSITION_FILLED" | "SL_MODIFIED" | "TP_MODIFIED" | "PARTIAL_CLOSE" | "POSITION_CLOSED";
  position_ticket: string;
  order_ticket?: string;
  deal_ticket?: string;
  symbol: string;
  direction: "LONG" | "SHORT";
  volume: number;
  price: number;
  stop_loss?: number;
  take_profit?: number;
  profit?: number;
  commission?: number;
  swap?: number;
  timestamp: number | string;
  screenshot_name?: string;
}

interface IngestCandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface IngestRequestPayload {
  action?: "event_batch" | "candle_batch" | "screenshot_upload";
  account_label?: string;
  account_number?: string | number;
  broker_server?: string;
  terminal_build?: number;
  // For event_batch
  events?: MT5EventPayload[];
  // For candle_batch
  position_ticket?: string | number;
  symbol?: string;
  timeframe?: "M1" | "M5" | "M15" | "H1" | "D1";
  bar_count?: number;
  bars?: IngestCandleBar[];
  // For screenshot_upload
  screenshot_type?: "ENTRY" | "EXIT" | "ANALYSIS";
  filename?: string;
  image_base64?: string;
  timestamp?: number | string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed. Use POST." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // 1. Authenticate Request via Bearer Ingest Token
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({ error: "Missing or invalid Authorization header. Expected 'Bearer <ingest_token>'." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const rawToken = authHeader.replace("Bearer ", "").trim();
  if (rawToken.length < 16) {
    return new Response(
      JSON.stringify({ error: "Unauthorized. Ingest token is invalid or malformed." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Compute SHA-256 hash of the ingest token to match database record
  const msgBuffer = new TextEncoder().encode(rawToken);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const tokenHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  // Initialize administrative Supabase client using server-side service role key
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(
      JSON.stringify({ error: "Server configuration error: missing database service role key." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Look up active token
  const { data: tokenRecord, error: tokenErr } = await supabase
    .from("mt5_ingest_tokens")
    .select("id, user_id, connection_id, is_active, expires_at")
    .eq("token_hash", tokenHash)
    .single();

  if (tokenErr || !tokenRecord || !tokenRecord.is_active) {
    return new Response(
      JSON.stringify({ error: "Unauthorized. Token revoked, inactive, or not found." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Explicitly reject if non-null token expiration has passed
  if (tokenRecord.expires_at) {
    const expiresAtMs = new Date(tokenRecord.expires_at).getTime();
    if (!isNaN(expiresAtMs) && expiresAtMs <= Date.now()) {
      return new Response(
        JSON.stringify({
          error: "Unauthorized. Ingest token has expired.",
          expired_at: tokenRecord.expires_at,
        }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  const userId = tokenRecord.user_id;
  const connectionId = tokenRecord.connection_id;

  // Verify connection belongs to user
  const { data: connectionRecord, error: connErr } = await supabase
    .from("mt5_connections")
    .select("id, user_id")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .single();

  if (connErr || !connectionRecord) {
    return new Response(
      JSON.stringify({ error: "Unauthorized. Connection record does not match authenticated token owner." }),
      { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Update token last_used_at timestamp
  await supabase
    .from("mt5_ingest_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", tokenRecord.id);

  // 2. Parse & Validate Payload Body
  let payload: IngestRequestPayload;
  try {
    payload = await req.json();
  } catch (_e) {
    return new Response(
      JSON.stringify({ error: "Malformed JSON payload body." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Update connection heartbeat & terminal metadata
  await supabase
    .from("mt5_connections")
    .update({
      status: "CONNECTED",
      mt5_account_number: payload.account_number ? String(payload.account_number) : null,
      broker_server: payload.broker_server || null,
      terminal_build: payload.terminal_build || null,
      last_sync_at: new Date().toISOString(),
      last_heartbeat_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", connectionId)
    .eq("user_id", userId);

  // ROUTE A: HISTORICAL CANDLE BATCH INGESTION
  if (payload.action === "candle_batch" && payload.bars) {
    if (!payload.symbol || !payload.timeframe || !Array.isArray(payload.bars)) {
      return new Response(
        JSON.stringify({ error: "candle_batch payload must include 'symbol', 'timeframe', and 'bars' array." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const validTimeframes = ["M1", "M5", "M15", "H1", "D1"];
    if (!validTimeframes.includes(payload.timeframe)) {
      return new Response(
        JSON.stringify({ error: `Invalid timeframe '${payload.timeframe}'. Supported: ${validTimeframes.join(", ")}.` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Validate OHLC mathematical consistency for every candle
    const validRows = [];
    let minTime = Infinity;
    let maxTime = -Infinity;

    for (const bar of payload.bars) {
      if (typeof bar.time !== "number" || bar.time <= 0) continue;
      if (bar.open <= 0 || bar.close <= 0) continue;
      if (bar.high < bar.low || bar.high < bar.open || bar.high < bar.close) continue;
      if (bar.low > bar.open || bar.low > bar.close) continue;

      const barDate = new Date(bar.time * 1000).toISOString();
      if (bar.time < minTime) minTime = bar.time;
      if (bar.time > maxTime) maxTime = bar.time;

      validRows.push({
        connection_id: connectionId,
        user_id: userId,
        symbol: payload.symbol.toUpperCase().trim(),
        timeframe: payload.timeframe,
        bar_time: barDate,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        tick_volume: bar.volume || 0,
      });
    }

    if (validRows.length > 0) {
      // Upsert candle bars into database
      const { error: upsertErr } = await supabase
        .from("mt5_candle_bars")
        .upsert(validRows, { onConflict: "connection_id, symbol, timeframe, bar_time" });

      if (upsertErr) {
        return new Response(
          JSON.stringify({ error: "Failed to persist candle bars", details: upsertErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update dataset metadata
      if (minTime !== Infinity && maxTime !== -Infinity) {
        await supabase
          .from("mt5_candle_datasets")
          .upsert(
            {
              connection_id: connectionId,
              user_id: userId,
              symbol: payload.symbol.toUpperCase().trim(),
              timeframe: payload.timeframe,
              start_time: new Date(minTime * 1000).toISOString(),
              end_time: new Date(maxTime * 1000).toISOString(),
              bar_count: validRows.length,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "connection_id, symbol, timeframe" }
          );
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        action: "candle_batch",
        symbol: payload.symbol,
        timeframe: payload.timeframe,
        bars_stored: validRows.length,
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // ROUTE B: SCREENSHOT BINARY UPLOAD
  if (payload.action === "screenshot_upload" && payload.image_base64) {
    if (!payload.symbol || !payload.position_ticket) {
      return new Response(
        JSON.stringify({ error: "screenshot_upload requires 'symbol' and 'position_ticket'." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Decode base64 image data
    let imageBytes: Uint8Array;
    try {
      const binaryString = atob(payload.image_base64);
      imageBytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        imageBytes[i] = binaryString.charCodeAt(i);
      }
    } catch (_err) {
      return new Response(
        JSON.stringify({ error: "Failed to decode base64 image data." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Find corresponding trade
    const positionTicket = String(payload.position_ticket);
    const { data: matchedTrades } = await supabase
      .from("trades")
      .select("id")
      .eq("user_id", userId)
      .eq("mt5_ticket", positionTicket)
      .limit(1);

    const tradeId = matchedTrades && matchedTrades.length > 0 ? matchedTrades[0].id : null;
    const cleanFilename = (payload.filename || `screenshot_${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${userId}/${tradeId || "unmatched"}/${Date.now()}_${cleanFilename}`;

    // Upload to private Supabase Storage
    const { error: storageErr } = await supabase.storage
      .from("trade-screenshots")
      .upload(storagePath, imageBytes, {
        contentType: "image/png",
        upsert: false,
      });

    if (storageErr) {
      return new Response(
        JSON.stringify({ error: "Storage upload failed", details: storageErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Record screenshot metadata in database if trade is matched
    if (tradeId) {
      await supabase.from("trade_screenshots").insert({
        user_id: userId,
        trade_id: tradeId,
        storage_path: storagePath,
        screenshot_type: payload.screenshot_type || "ENTRY",
        timeframe: "M5",
        caption: `MT5 Auto Capture: ${cleanFilename}`,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        action: "screenshot_upload",
        storage_path: storagePath,
        trade_id: tradeId,
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // ROUTE C: TRADE EVENT BATCH INGESTION (Default)
  if (!payload.events || !Array.isArray(payload.events)) {
    return new Response(
      JSON.stringify({ error: "Payload must contain an 'events' array or specify valid action." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Limit maximum batch size
  if (payload.events.length > 100) {
    return new Response(
      JSON.stringify({ error: "Batch size exceeds maximum limit of 100 events per request." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Find or create default journal for this user to associate incoming MT5 trades
  let journalId: string;
  const { data: journals } = await supabase
    .from("journals")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1);

  if (journals && journals.length > 0) {
    journalId = journals[0].id;
  } else {
    // Create an auto-provisioned MT5 journal if none exist
    const { data: newJournal } = await supabase
      .from("journals")
      .insert({
        user_id: userId,
        name: payload.account_label || `MT5 Account #${payload.account_number || "Default"}`,
        account_label: `MT5 #${payload.account_number || "Default"}`,
        currency: "USD",
        initial_balance: 100000.0,
        current_balance: 100000.0,
      })
      .select("id")
      .single();

    journalId = newJournal?.id || "";
  }

  // Process Events with Idempotency & Reconciliation
  const processedEventKeys: string[] = [];
  const duplicateSkippedKeys: string[] = [];

  for (const ev of payload.events) {
    if (!ev.idempotency_key) continue;

    // Check if event was already recorded (idempotency check)
    const { data: existingEvent } = await supabase
      .from("trade_events")
      .select("id")
      .eq("idempotency_key", ev.idempotency_key)
      .maybeSingle();

    if (existingEvent) {
      duplicateSkippedKeys.push(ev.idempotency_key);
      continue;
    }

    const eventDate = typeof ev.timestamp === "number"
      ? new Date(ev.timestamp * 1000).toISOString()
      : new Date(ev.timestamp).toISOString();

    // Reconcile: Find if there is an active trade for this position ticket
    const positionTicket = String(ev.position_ticket);
    const { data: matchedTrades } = await supabase
      .from("trades")
      .select("*")
      .eq("user_id", userId)
      .eq("mt5_ticket", positionTicket)
      .limit(1);

    let tradeId: string;

    if (matchedTrades && matchedTrades.length > 0) {
      const existingTrade = matchedTrades[0];
      tradeId = existingTrade.id;

      // Update trade based on transaction event without touching user reviews or notes
      if (ev.event_type === "SL_MODIFIED" || ev.event_type === "TP_MODIFIED") {
        await supabase
          .from("trades")
          .update({
            stop_loss: ev.stop_loss ?? existingTrade.stop_loss,
            take_profit: ev.take_profit ?? existingTrade.take_profit,
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      } else if (ev.event_type === "PARTIAL_CLOSE") {
        const remainingVolume = Math.max(0, Number(existingTrade.volume) - Number(ev.volume));
        const newNetPnl = Number(existingTrade.net_pnl) + Number(ev.profit || 0) + Number(ev.commission || 0);

        await supabase
          .from("trades")
          .update({
            volume: remainingVolume,
            net_pnl: newNetPnl,
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      } else if (ev.event_type === "POSITION_CLOSED") {
        const finalNetPnl = Number(existingTrade.net_pnl) + Number(ev.profit || 0) + Number(ev.commission || 0) + Number(ev.swap || 0);

        await supabase
          .from("trades")
          .update({
            status: "CLOSED",
            exit_time: eventDate,
            exit_price: ev.price,
            net_pnl: finalNetPnl,
            gross_pnl: Number(existingTrade.gross_pnl) + Number(ev.profit || 0),
            commission: Number(existingTrade.commission) + Number(ev.commission || 0),
            swap: Number(existingTrade.swap) + Number(ev.swap || 0),
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      }
    } else {
      // New trade opening
      const { data: newTrade } = await supabase
        .from("trades")
        .insert({
          user_id: userId,
          journal_id: journalId,
          symbol: ev.symbol,
          direction: ev.direction || "LONG",
          status: ev.event_type === "POSITION_CLOSED" ? "CLOSED" : "OPEN",
          entry_time: eventDate,
          entry_price: ev.price,
          volume: ev.volume,
          stop_loss: ev.stop_loss || null,
          take_profit: ev.take_profit || null,
          commission: ev.commission || 0,
          swap: ev.swap || 0,
          gross_pnl: ev.profit || 0,
          net_pnl: (ev.profit || 0) + (ev.commission || 0) + (ev.swap || 0),
          mt5_ticket: positionTicket,
          mt5_account: String(payload.account_number || ""),
          broker_server: payload.broker_server || null,
          source: "MT5_EA",
        })
        .select("id")
        .single();

      tradeId = newTrade?.id || "";

      // Initialize default empty trade review so reflections can be added later
      if (tradeId) {
        await supabase.from("trade_reviews").insert({
          user_id: userId,
          trade_id: tradeId,
          is_complete: false,
          strategy: "MT5 Automated Ingest",
          entry_rationale: `Executed via MT5 Terminal #${payload.account_number || "Default"}`,
        });
      }
    }

    // Insert trade event record
    if (tradeId) {
      await supabase.from("trade_events").insert({
        user_id: userId,
        trade_id: tradeId,
        event_type: ev.event_type,
        timestamp: eventDate,
        price: ev.price,
        volume: ev.volume,
        sl: ev.stop_loss || null,
        tp: ev.take_profit || null,
        realized_pnl: ev.profit !== undefined ? ev.profit : null,
        note: `Deal #${ev.deal_ticket || ""} Order #${ev.order_ticket || ""}`,
        mt5_deal_ticket: ev.deal_ticket ? String(ev.deal_ticket) : null,
        mt5_order_ticket: ev.order_ticket ? String(ev.order_ticket) : null,
        idempotency_key: ev.idempotency_key,
      });

      processedEventKeys.push(ev.idempotency_key);
    }
  }

  // Record sync receipt
  const receiptBatchKey = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  await supabase.from("mt5_sync_receipts").insert({
    connection_id: connectionId,
    idempotency_key: receiptBatchKey,
    event_count: processedEventKeys.length,
    status: "SUCCESS",
  });

  return new Response(
    JSON.stringify({
      success: true,
      action: "event_batch",
      connection_id: connectionId,
      processed_events: processedEventKeys,
      duplicate_skipped: duplicateSkippedKeys,
      timestamp: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }
  );
});

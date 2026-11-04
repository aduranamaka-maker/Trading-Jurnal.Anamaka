// TradeJournal MetaTrader 5 Edge Ingestion Function
// Follows Supabase Edge Runtime & Deno specifications
// Endpoints: https://<project-ref>.supabase.co/functions/v1/mt5-ingest

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface MT5EventPayload {
  idempotency_key: string;
  event_type: "ORDER_OPEN" | "POSITION_FILLED" | "SL_MODIFIED" | "TP_MODIFIED" | "PARTIAL_CLOSE" | "POSITION_CLOSED";
  position_ticket: string | number;
  order_ticket?: string | number;
  deal_ticket?: string | number;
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
  action?: "event_batch" | "candle_batch" | "screenshot_upload" | "fetch_strategies" | "trade_review";
  account_label?: string;
  account_number?: string | number;
  broker_server?: string;
  terminal_build?: number;
  // For event_batch
  events?: MT5EventPayload[];
  // For candle_batch & trade_review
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
  // For trade_review
  skipped?: boolean;
  strategy?: string;
  setup?: string;
  notes?: string;
  entry_rationale?: string;
  emotion?: string;
  rating?: number;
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

  // Look up active token using verified column `revoked_at` (is_active does not exist in schema)
  const { data: tokenRecord, error: tokenErr } = await supabase
    .from("mt5_ingest_tokens")
    .select("id, user_id, connection_id, revoked_at, expires_at")
    .eq("token_hash", tokenHash)
    .single();

  if (tokenErr || !tokenRecord || tokenRecord.revoked_at !== null) {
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

  // ROUTE 0-A: FETCH USER STRATEGIES FOR MT5 EA
  if (payload.action === "fetch_strategies") {
    try {
      const { data: profile, error: profileErr } = await supabase
        .from("profiles")
        .select("strategies")
        .eq("id", userId)
        .maybeSingle();

      let strategies: string[] = [];
      if (!profileErr && profile && Array.isArray(profile.strategies) && profile.strategies.length > 0) {
        strategies = profile.strategies.map((s: any) => String(s).trim()).filter(Boolean);
      }

      // If user profile has no custom strategies configured, fall back to default catalog
      if (strategies.length === 0) {
        strategies = [
          "ICT Fair Value Gap (FVG)",
          "London Session Liquidity Sweep",
          "NY Open Momentum Breakout",
          "Daily Order Block Retest",
          "High Volume Node Trend Continuation",
          "Liquidity Sweep & MSS",
          "Break & Retest",
          "Supply & Demand Zone",
        ];
      }

      return new Response(
        JSON.stringify({
          success: true,
          strategies,
          count: strategies.length,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (fetchErr: any) {
      return new Response(
        JSON.stringify({ error: `Failed to fetch strategies: ${fetchErr?.message || fetchErr}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  // ROUTE 0-B: TRADE REVIEW SUBMISSION FROM MT5 EA
  if (payload.action === "trade_review") {
    if (!payload.position_ticket) {
      return new Response(
        JSON.stringify({ error: "trade_review payload must include 'position_ticket'." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const ticketStr = String(payload.position_ticket).trim();
    const isSkipped = Boolean(payload.skipped);

    try {
      // Find trade by user_id and mt5_ticket
      const { data: matchedTrade, error: findErr } = await supabase
        .from("trades")
        .select("id, setup, notes, emotion, rating, review_complete")
        .eq("user_id", userId)
        .eq("mt5_ticket", ticketStr)
        .maybeSingle();

      if (findErr) {
        return new Response(
          JSON.stringify({ error: `Database error querying trade for ticket ${ticketStr}: ${findErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!matchedTrade) {
        return new Response(
          JSON.stringify({
            success: false,
            error: `Trade not found for position_ticket '${ticketStr}'.`,
            position_ticket: ticketStr,
          }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const updatePayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (isSkipped) {
        updatePayload.review_complete = false;
      } else {
        updatePayload.review_complete = true;
        const strategyVal = payload.strategy || payload.setup;
        if (strategyVal !== undefined) {
          updatePayload.setup = String(strategyVal).trim();
        }

        // Support both entry_rationale and notes fields from EA v4.10
        let notesVal = '';
        if (payload.entry_rationale && payload.notes) {
          const rat = String(payload.entry_rationale).trim();
          const nts = String(payload.notes).trim();
          notesVal = rat === nts ? rat : `${rat}\n\n${nts}`;
        } else if (payload.notes) {
          notesVal = String(payload.notes).trim();
        } else if (payload.entry_rationale) {
          notesVal = String(payload.entry_rationale).trim();
        }

        if (notesVal) {
          updatePayload.notes = notesVal;
        }

        if (payload.emotion !== undefined) {
          updatePayload.emotion = String(payload.emotion).trim();
        }
        if (payload.rating !== undefined) {
          const numRating = Number(payload.rating);
          updatePayload.rating = !isNaN(numRating)
            ? Math.max(1, Math.min(5, Math.round(numRating)))
            : null;
        }
      }

      const { error: updateErr } = await supabase
        .from("trades")
        .update(updatePayload)
        .eq("id", matchedTrade.id)
        .eq("user_id", userId);

      if (updateErr) {
        return new Response(
          JSON.stringify({ error: `Failed to update trade review: ${updateErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          skipped: isSkipped,
          trade_id: matchedTrade.id,
          position_ticket: ticketStr,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (reviewErr: any) {
      return new Response(
        JSON.stringify({ error: `Unexpected error during trade_review: ${reviewErr?.message || reviewErr}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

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
    // Note: mt5_candle_bars columns: user_id, symbol, timeframe, bar_time, open, high, low, close, volume
    // Unique constraint: (user_id, symbol, timeframe, bar_time)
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
        user_id: userId,
        symbol: payload.symbol.toUpperCase().trim(),
        timeframe: payload.timeframe,
        bar_time: barDate,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume || 0,
      });
    }

    if (validRows.length > 0) {
      // Upsert candle bars into database
      const { error: upsertErr } = await supabase
        .from("mt5_candle_bars")
        .upsert(validRows, { onConflict: "user_id, symbol, timeframe, bar_time" });

      if (upsertErr) {
        return new Response(
          JSON.stringify({ error: "Failed to persist candle bars", details: upsertErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update mt5_candle_datasets metadata (columns: user_id, symbol, timeframe, position_ticket, start_time, end_time, bar_count)
      if (minTime !== Infinity && maxTime !== -Infinity) {
        const { data: existingDs } = await supabase
          .from("mt5_candle_datasets")
          .select("id")
          .eq("user_id", userId)
          .eq("symbol", payload.symbol.toUpperCase().trim())
          .eq("timeframe", payload.timeframe)
          .maybeSingle();

        if (existingDs) {
          await supabase
            .from("mt5_candle_datasets")
            .update({
              start_time: new Date(minTime * 1000).toISOString(),
              end_time: new Date(maxTime * 1000).toISOString(),
              bar_count: validRows.length,
              position_ticket: payload.position_ticket ? Number(payload.position_ticket) : null,
            })
            .eq("id", existingDs.id);
        } else {
          await supabase
            .from("mt5_candle_datasets")
            .insert({
              user_id: userId,
              symbol: payload.symbol.toUpperCase().trim(),
              timeframe: payload.timeframe,
              position_ticket: payload.position_ticket ? Number(payload.position_ticket) : null,
              start_time: new Date(minTime * 1000).toISOString(),
              end_time: new Date(maxTime * 1000).toISOString(),
              bar_count: validRows.length,
            });
        }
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

    // Find corresponding trade by mt5_ticket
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

  // Find or create default trading account for this user to associate incoming MT5 trades
  let accountId: string;
  const { data: accounts } = await supabase
    .from("trading_accounts")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);

  if (accounts && accounts.length > 0) {
    accountId = accounts[0].id;
  } else {
    // Create an auto-provisioned trading account if none exist
    const { data: newAccount } = await supabase
      .from("trading_accounts")
      .insert({
        user_id: userId,
        name: payload.account_label || `MT5 Account #${payload.account_number || "Default"}`,
        account_type: "live",
        broker: payload.broker_server || "MT5",
        initial_balance_usd: 10000.0,
        notes: "Auto-provisioned by MT5 EA",
      })
      .select("id")
      .single();

    accountId = newAccount?.id || "";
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

    const positionTicket = String(ev.position_ticket);

    // Reconcile: Match trade precisely by user_id, account_id, and mt5_ticket
    const { data: matchedTrade } = await supabase
      .from("trades")
      .select("*")
      .eq("user_id", userId)
      .eq("account_id", accountId)
      .eq("mt5_ticket", positionTicket)
      .maybeSingle();

    let tradeId: string = matchedTrade ? matchedTrade.id : "";

    if (matchedTrade) {
      if (ev.event_type === "POSITION_CLOSED") {
        await supabase
          .from("trades")
          .update({
            status: "closed",
            closed_at: eventDate,
            exit_price: ev.price,
            gross_pnl_usd: (Number(matchedTrade.gross_pnl_usd) || 0) + (Number(ev.profit) || 0),
            fees_usd: (Number(matchedTrade.fees_usd) || 0) + (Number(ev.commission) || 0),
            swap_usd: (Number(matchedTrade.swap_usd) || 0) + (Number(ev.swap) || 0),
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      } else if (ev.event_type === "PARTIAL_CLOSE") {
        const remainingQuantity = Math.max(0.01, (Number(matchedTrade.quantity) || 1.0) - (Number(ev.volume) || 0));
        await supabase
          .from("trades")
          .update({
            quantity: remainingQuantity,
            gross_pnl_usd: (Number(matchedTrade.gross_pnl_usd) || 0) + (Number(ev.profit) || 0),
            fees_usd: (Number(matchedTrade.fees_usd) || 0) + (Number(ev.commission) || 0),
            swap_usd: (Number(matchedTrade.swap_usd) || 0) + (Number(ev.swap) || 0),
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      } else if (ev.event_type === "SL_MODIFIED") {
        await supabase
          .from("trades")
          .update({
            stop_loss: ev.stop_loss || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      } else if (ev.event_type === "TP_MODIFIED") {
        await supabase
          .from("trades")
          .update({
            take_profit: ev.take_profit || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", tradeId);
      }
    } else {
      // New trade opening or standalone position
      const dbDirection = (ev.direction || "long").toLowerCase() === "short" ? "short" : "long";
      const dbStatus = ev.event_type === "POSITION_CLOSED" ? "closed" : "open";

      // CRITICAL: Exclude net_pnl_usd (calculated generated column in PostgreSQL)
      const { data: newTrade, error: insertTradeErr } = await supabase
        .from("trades")
        .insert({
          user_id: userId,
          account_id: accountId,
          instrument: (ev.symbol || "EURUSD").toUpperCase().trim(),
          direction: dbDirection,
          status: dbStatus,
          opened_at: eventDate,
          closed_at: dbStatus === "closed" ? eventDate : null,
          entry_price: ev.price,
          exit_price: dbStatus === "closed" ? ev.price : null,
          quantity: ev.volume || 1.0,
          stop_loss: ev.stop_loss || null,
          take_profit: ev.take_profit || null,
          gross_pnl_usd: ev.profit !== undefined ? Number(ev.profit) : 0,
          fees_usd: ev.commission !== undefined ? Number(ev.commission) : 0,
          swap_usd: ev.swap !== undefined ? Number(ev.swap) : 0,
          setup: "MT5 EA Sync",
          notes: `MT5 Deal #${ev.deal_ticket || ""} Order #${ev.order_ticket || ""}`,
          mt5_ticket: positionTicket,
          source: "MT5",
        })
        .select("id")
        .single();

      if (!insertTradeErr && newTrade) {
        tradeId = newTrade.id;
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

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

  // Look up active token using verified column `revoked_at`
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

  // Reject if token expiration has passed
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

  // Verify connection belongs to user and fetch existing link
  const { data: connectionRecord, error: connErr } = await supabase
    .from("mt5_connections")
    .select("id, user_id, account_id, account_label")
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

        let notesVal = "";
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
      const { error: upsertErr } = await supabase
        .from("mt5_candle_bars")
        .upsert(validRows, { onConflict: "user_id, symbol, timeframe, bar_time" });

      if (upsertErr) {
        return new Response(
          JSON.stringify({ error: "Failed to persist candle bars", details: upsertErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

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

    const positionTicket = String(payload.position_ticket).trim();
    const cleanFilename = (payload.filename || `screenshot_${Date.now()}.png`).replace(/[^a-zA-Z0-9._-]/g, "_");

    // Match trade using user_id, mt5_ticket, and connection/account
    let tradeQuery = supabase
      .from("trades")
      .select("id, account_id, created_at")
      .eq("user_id", userId)
      .eq("mt5_ticket", positionTicket);

    if (connectionRecord?.account_id) {
      tradeQuery = tradeQuery.eq("account_id", connectionRecord.account_id);
    }

    let { data: matchedTrades } = await tradeQuery.order("created_at", { ascending: false }).limit(1);
    let tradeId = matchedTrades && matchedTrades.length > 0 ? matchedTrades[0].id : null;

    // Retry once after 600ms if trade is concurrently in flight
    if (!tradeId) {
      await new Promise((r) => setTimeout(r, 600));
      const { data: retryTrades } = await tradeQuery.order("created_at", { ascending: false }).limit(1);
      if (retryTrades && retryTrades.length > 0) {
        tradeId = retryTrades[0].id;
      }
    }

    // Determine target storage path: if tradeId exists, use tradeId; otherwise store under pending_${positionTicket}
    const storagePath = tradeId
      ? `${userId}/${tradeId}/${Date.now()}_${cleanFilename}`
      : `${userId}/pending_${positionTicket}/${Date.now()}_${cleanFilename}`;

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

    // If tradeId is known, record metadata into trade_screenshots with strict error verification
    let screenshotId: string | null = null;
    if (tradeId) {
      const { data: ssRow, error: metaErr } = await supabase.from("trade_screenshots").insert({
        user_id: userId,
        trade_id: tradeId,
        storage_path: storagePath,
        screenshot_type: payload.screenshot_type || "ENTRY",
        timeframe: payload.timeframe || "M5",
        caption: `MT5 Auto Capture: ${cleanFilename}`,
      }).select("id").maybeSingle();

      if (metaErr) {
        console.error("Failed to insert trade_screenshots metadata:", metaErr);
        return new Response(
          JSON.stringify({
            error: "Failed to store screenshot metadata in trade_screenshots",
            details: metaErr.message,
            storage_path: storagePath,
            uploaded: true,
            linked: false,
          }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      screenshotId = ssRow?.id || null;
    }

    return new Response(
      JSON.stringify({
        success: true,
        action: "screenshot_upload",
        storage_path: storagePath,
        trade_id: tradeId,
        screenshot_id: screenshotId,
        linked: Boolean(tradeId && screenshotId),
        status: tradeId ? "LINKED" : "PENDING_TRADE_MATCH",
        position_ticket: positionTicket,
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

  if (payload.events.length > 100) {
    return new Response(
      JSON.stringify({ error: "Batch size exceeds maximum limit of 100 events per request." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // 3. ADVANCED ACCOUNT RESOLUTION LOGIC (Strict 5-step hierarchy):
  // 1. First: mt5_connections.account_id
  // 2. Second: Exact account name match
  // 3. Third: Partial account name match
  // 4. Fourth: Matching MT5 account number with name or notes
  // 5. Fifth: Create dedicated new account (never default to oldest/arbitrary account)
  let accountId = "";
  const accountLabel = (payload.account_label || "").trim();
  const accountNumberStr = payload.account_number ? String(payload.account_number).trim() : "";

  // Step 1: Check mt5_connections.account_id
  if (connectionRecord.account_id) {
    const { data: linkedAcc } = await supabase
      .from("trading_accounts")
      .select("id")
      .eq("id", connectionRecord.account_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (linkedAcc?.id) {
      accountId = linkedAcc.id;
    }
  }

  if (!accountId) {
    const { data: userAccounts } = await supabase
      .from("trading_accounts")
      .select("id, name, notes")
      .eq("user_id", userId);

    const accountsList = userAccounts || [];

    // Step 2: Exact account name match
    if (accountLabel) {
      const exact = accountsList.find(
        (a) => a.name.trim().toLowerCase() === accountLabel.toLowerCase()
      );
      if (exact) accountId = exact.id;
    }

    // Step 3: Partial account name match
    if (!accountId && accountLabel) {
      const partial = accountsList.find((a) => {
        const aName = a.name.trim().toLowerCase();
        const lName = accountLabel.toLowerCase();
        return aName.includes(lName) || lName.includes(aName);
      });
      if (partial) accountId = partial.id;
    }

    // Step 4: Matching MT5 account number with account name or notes
    if (!accountId && accountNumberStr) {
      const byNumber = accountsList.find((a) => {
        const nameMatch = a.name && a.name.includes(accountNumberStr);
        const notesMatch = a.notes && a.notes.includes(accountNumberStr);
        return nameMatch || notesMatch;
      });
      if (byNumber) accountId = byNumber.id;
    }

    // Step 5: Provision dedicated new account
    if (!accountId) {
      const newName = accountLabel || (accountNumberStr ? `MT5 #${accountNumberStr}` : "MT5 Dedicated Account");
      const { data: newAccount, error: createAccErr } = await supabase
        .from("trading_accounts")
        .insert({
          user_id: userId,
          name: newName,
          account_type: "live",
          broker: payload.broker_server || "MT5 Broker",
          initial_balance_usd: 10000.0,
          notes: `Auto-provisioned MT5 Account #${accountNumberStr || "N/A"} (${payload.broker_server || "MT5"})`,
        })
        .select("id")
        .single();

      if (createAccErr || !newAccount) {
        return new Response(
          JSON.stringify({ error: `Failed to provision dedicated trading account: ${createAccErr?.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      accountId = newAccount.id;

      // Link newly created account to connection
      await supabase
        .from("mt5_connections")
        .update({ account_id: accountId })
        .eq("id", connectionId)
        .eq("user_id", userId);
    }
  }

  // 4. Process Events with Idempotency, Real Lifecycle, and Durable Delivery Queue
  const processedEventKeys: string[] = [];
  const duplicateSkippedKeys: string[] = [];

  for (const ev of payload.events) {
    if (!ev.idempotency_key) continue;

    const eventDate = typeof ev.timestamp === "number"
      ? new Date(ev.timestamp * 1000).toISOString()
      : new Date(ev.timestamp).toISOString();

    const positionTicket = String(ev.position_ticket);

    // Check if event was already recorded in trade_events (idempotency check)
    const { data: existingEvent } = await supabase
      .from("trade_events")
      .select("id, trade_id")
      .eq("idempotency_key", ev.idempotency_key)
      .maybeSingle();

    let tradeId: string = existingEvent?.trade_id || "";

    if (!existingEvent) {
      // Reconcile: Match trade precisely by user_id, account_id, and mt5_ticket
      const { data: matchedTrade, error: matchErr } = await supabase
        .from("trades")
        .select("*")
        .eq("user_id", userId)
        .eq("account_id", accountId)
        .eq("mt5_ticket", positionTicket)
        .maybeSingle();

      if (matchErr) {
        return new Response(
          JSON.stringify({ error: `Database error querying trade: ${matchErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      tradeId = matchedTrade ? matchedTrade.id : "";

      if (matchedTrade) {
        if (ev.event_type === "POSITION_CLOSED") {
          const { error: updateTradeErr } = await supabase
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

          if (updateTradeErr) {
            return new Response(
              JSON.stringify({ error: `Failed to update closed trade: ${updateTradeErr.message}` }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        } else if (ev.event_type === "PARTIAL_CLOSE") {
          const remainingQuantity = Math.max(0.01, (Number(matchedTrade.quantity) || 1.0) - (Number(ev.volume) || 0));
          const { error: updateTradeErr } = await supabase
            .from("trades")
            .update({
              quantity: remainingQuantity,
              gross_pnl_usd: (Number(matchedTrade.gross_pnl_usd) || 0) + (Number(ev.profit) || 0),
              fees_usd: (Number(matchedTrade.fees_usd) || 0) + (Number(ev.commission) || 0),
              swap_usd: (Number(matchedTrade.swap_usd) || 0) + (Number(ev.swap) || 0),
              updated_at: new Date().toISOString(),
            })
            .eq("id", tradeId);

          if (updateTradeErr) {
            return new Response(
              JSON.stringify({ error: `Failed to update partial close: ${updateTradeErr.message}` }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        } else if (ev.event_type === "SL_MODIFIED") {
          const { error: updateTradeErr } = await supabase
            .from("trades")
            .update({
              stop_loss: ev.stop_loss || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", tradeId);

          if (updateTradeErr) {
            return new Response(
              JSON.stringify({ error: `Failed to update trade SL: ${updateTradeErr.message}` }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        } else if (ev.event_type === "TP_MODIFIED") {
          const { error: updateTradeErr } = await supabase
            .from("trades")
            .update({
              take_profit: ev.take_profit || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", tradeId);

          if (updateTradeErr) {
            return new Response(
              JSON.stringify({ error: `Failed to update trade TP: ${updateTradeErr.message}` }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      } else {
        // Lifecycle rule: Do NOT create a fake trade for pending order placement (ORDER_OPEN)
        if (ev.event_type === "ORDER_OPEN") {
          // Pending order only - no fake trade created
        } else {
          // POSITION_FILLED or standalone closed position
          const dbDirection = (ev.direction || "long").toLowerCase() === "short" ? "short" : "long";
          const dbStatus = ev.event_type === "POSITION_CLOSED" ? "closed" : "open";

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

          if (insertTradeErr || !newTrade) {
            return new Response(
              JSON.stringify({ error: `Failed to insert trade: ${insertTradeErr?.message}` }),
              { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          tradeId = newTrade.id;
        }
      }

      // Record trade event in permanent history if tradeId is known
      if (tradeId) {
        const { error: insertEventErr } = await supabase.from("trade_events").insert({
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

        if (insertEventErr) {
          return new Response(
            JSON.stringify({ error: `Failed to record trade event: ${insertEventErr.message}` }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Reconcile and link any pending screenshots uploaded prior to trade creation
      if (tradeId && positionTicket) {
        await reconcilePendingScreenshotsForTicket(supabase, userId, tradeId, positionTicket);
      }

      processedEventKeys.push(ev.idempotency_key);
    } else {
      duplicateSkippedKeys.push(ev.idempotency_key);
    }

    // 5. Enqueue into mt5_delivery_queue (Durable delivery queue for frontend confirmation)
    // Ensures if event was skipped in trades due to duplicate retry, but missing in queue, it is re-queued.
    const queuePayload = {
      event_type: ev.event_type,
      position_ticket: ev.position_ticket,
      order_ticket: ev.order_ticket,
      deal_ticket: ev.deal_ticket,
      symbol: (ev.symbol || "").toUpperCase().trim(),
      direction: ev.direction,
      volume: ev.volume,
      price: ev.price,
      stop_loss: ev.stop_loss || null,
      take_profit: ev.take_profit || null,
      profit: ev.profit !== undefined ? Number(ev.profit) : 0,
      commission: ev.commission !== undefined ? Number(ev.commission) : 0,
      swap: ev.swap !== undefined ? Number(ev.swap) : 0,
      timestamp: eventDate,
      account_id: accountId,
      trade_id: tradeId || null,
    };

    const { error: queueErr } = await supabase
      .from("mt5_delivery_queue")
      .upsert(
        {
          user_id: userId,
          connection_id: connectionId,
          idempotency_key: ev.idempotency_key,
          payload: queuePayload,
          status: "pending",
          received_at: new Date().toISOString(),
          delivery_attempts: 0,
        },
        { onConflict: "connection_id, idempotency_key" }
      );

    if (queueErr) {
      return new Response(
        JSON.stringify({ error: `Failed to enqueue delivery message: ${queueErr.message}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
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
      account_id: accountId,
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

/**
 * Reconciles any pending screenshots uploaded prior to trade creation in the database
 */
async function reconcilePendingScreenshotsForTicket(
  supabase: any,
  userId: string,
  tradeId: string,
  positionTicket: string
) {
  try {
    const folder = `${userId}/pending_${positionTicket}`;
    const { data: files, error: listErr } = await supabase.storage
      .from("trade-screenshots")
      .list(folder);

    if (listErr || !files || files.length === 0) return;

    for (const f of files) {
      if (!f.name) continue;
      const oldPath = `${folder}/${f.name}`;
      const newPath = `${userId}/${tradeId}/${f.name}`;

      const { error: moveErr } = await supabase.storage
        .from("trade-screenshots")
        .move(oldPath, newPath);

      const finalStoragePath = moveErr ? oldPath : newPath;
      const ssType = /exit|close/i.test(f.name) ? "EXIT" : "ENTRY";

      const { data: existing } = await supabase
        .from("trade_screenshots")
        .select("id")
        .eq("user_id", userId)
        .eq("trade_id", tradeId)
        .eq("storage_path", finalStoragePath)
        .maybeSingle();

      if (!existing) {
        await supabase.from("trade_screenshots").insert({
          user_id: userId,
          trade_id: tradeId,
          storage_path: finalStoragePath,
          screenshot_type: ssType,
          timeframe: "M5",
          caption: `MT5 Auto Reconciled: ${f.name}`,
        });
      }
    }
  } catch (err) {
    console.warn(`[reconcilePendingScreenshots] Warning for ticket ${positionTicket}:`, err);
  }
}

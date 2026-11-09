// TradeJournal MT5 Durable Delivery & Acknowledgment Edge Function (v2)
// Follows Supabase Edge Runtime & Deno specifications
// Endpoints: https://<project-ref>.supabase.co/functions/v1/mt5-delivery

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ClaimPayload {
  action: "claim";
  limit?: number;
}

interface AckPayload {
  action: "ack";
  delivery_id: string;
}

type DeliveryRequest = ClaimPayload | AckPayload;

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

  // 1. Authenticate Request via User Session JWT
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({
        code: "UNAUTHORIZED_NO_AUTH_HEADER",
        message: "Missing authorization header",
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const rawJwt = authHeader.replace("Bearer ", "").trim();
  if (!rawJwt || rawJwt.split(".").length !== 3) {
    return new Response(
      JSON.stringify({
        code: "UNAUTHORIZED_INVALID_JWT_FORMAT",
        message: "Invalid JWT",
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

  if (!supabaseUrl || !supabaseServiceKey) {
    return new Response(
      JSON.stringify({ error: "Server configuration error: missing service role credentials." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Administrative client for database calls
  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

  // Validate the JWT against Supabase Auth service
  const { data: authUser, error: authError } = await supabaseAdmin.auth.getUser(rawJwt);
  if (authError || !authUser?.user) {
    return new Response(
      JSON.stringify({
        code: "UNAUTHORIZED_INVALID_JWT",
        message: authError?.message || "Invalid or expired user session.",
      }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const userId = authUser.user.id;

  // 2. Parse Request Body
  let body: DeliveryRequest;
  try {
    body = await req.json();
  } catch (_e) {
    return new Response(
      JSON.stringify({ error: "Malformed JSON body." }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // 3. ACTION: CLAIM MESSAGES
  if (body.action === "claim") {
    const limit = Math.max(1, Math.min(100, Number(body.limit) || 50));

    try {
      const { data: messages, error: claimErr } = await supabaseAdmin.rpc(
        "claim_mt5_delivery_messages",
        {
          p_user_id: userId,
          p_limit: limit,
        }
      );

      if (claimErr) {
        return new Response(
          JSON.stringify({ error: `Failed to claim delivery messages: ${claimErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          messages: messages || [],
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ error: `Internal error claiming messages: ${err?.message || err}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  // 4. ACTION: ACKNOWLEDGE MESSAGE
  if (body.action === "ack") {
    if (!body.delivery_id || typeof body.delivery_id !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing or invalid 'delivery_id' parameter." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    try {
      const { data: ackResult, error: ackErr } = await supabaseAdmin.rpc(
        "ack_mt5_delivery_message",
        {
          p_user_id: userId,
          p_delivery_id: body.delivery_id,
        }
      );

      if (ackErr) {
        return new Response(
          JSON.stringify({ error: `Failed to acknowledge message: ${ackErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const firstRow = Array.isArray(ackResult) ? ackResult[0] : ackResult;

      if (!firstRow || !firstRow.success) {
        return new Response(
          JSON.stringify({ error: "Delivery not found or not yet claimed" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          delivery_id: body.delivery_id,
          status: "acknowledged",
          acknowledged_at: firstRow.acknowledged_at,
          delete_after: firstRow.delete_after,
          retention_seconds: 60,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ error: `Internal error acknowledging message: ${err?.message || err}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  // Unknown action
  return new Response(
    JSON.stringify({ error: `Unknown action '${(body as any).action}'. Supported: 'claim', 'ack'.` }),
    { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});

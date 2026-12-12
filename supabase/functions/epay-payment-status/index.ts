import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

type EpayPayment = {
  id?: unknown;
  order_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  livemode?: unknown;
};

type LocalPaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "disputed";

function getEpayApiBaseUrl(secretKey: string): string | null {
  if (secretKey.startsWith("sk_test_")) return "https://sandbox-api.epay.lk";
  if (secretKey.startsWith("sk_live_")) return "https://api.epay.lk";
  return null;
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: corsHeaders });
}

function statusResponse(status: LocalPaymentStatus): Response {
  return Response.json({ status }, { headers: corsHeaders });
}

function isLocalPaymentStatus(status: string): status is LocalPaymentStatus {
  return ["pending", "paid", "failed", "cancelled", "disputed"].includes(status);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Only POST requests are supported.", 405);
  }

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) {
      return errorResponse("Sign in before checking an ePay payment.", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const secretKey = Deno.env.get("EPAY_SECRET_KEY");
    const apiBaseUrl = secretKey ? getEpayApiBaseUrl(secretKey) : null;
    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !secretKey || !apiBaseUrl) {
      return errorResponse("ePay or Supabase Edge Function settings are incomplete.", 500);
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return errorResponse("A valid JSON request body is required.", 400);
    }
    const orderId = body.orderId;
    if (
      typeof orderId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(orderId)
    ) {
      return errorResponse("A valid payment order is required.", 400);
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const {
      data: { user },
      error: userError,
    } = await callerClient.auth.getUser();
    if (userError || !user) {
      return errorResponse("The signed-in session is invalid.", 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: storedPayment, error: paymentError } = await adminClient
      .from("featured_property_payments")
      .select("order_id, owner_id, amount, currency, status, gateway_payment_id")
      .eq("order_id", orderId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (!storedPayment) return errorResponse("The payment order could not be found.", 404);
    if (
      typeof storedPayment.status !== "string" ||
      !isLocalPaymentStatus(storedPayment.status)
    ) {
      throw new Error("The stored payment status is invalid.");
    }
    if (storedPayment.status !== "pending") {
      return statusResponse(storedPayment.status);
    }
    if (!storedPayment.gateway_payment_id) {
      return statusResponse("pending");
    }

    const epayResponse = await fetch(
      `${apiBaseUrl}/v1/payments/${encodeURIComponent(storedPayment.gateway_payment_id)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } },
    );
    if (!epayResponse.ok) {
      console.error("ePay payment lookup failed with HTTP status:", epayResponse.status);
      return errorResponse(
        `ePay could not verify the payment (HTTP ${epayResponse.status}).`,
        502,
      );
    }

    const epayPayment = await epayResponse.json() as EpayPayment;
    const expectedLivemode = apiBaseUrl === "https://api.epay.lk";
    const expectedAmount = Math.round(Number(storedPayment.amount) * 100);
    if (
      epayPayment.id !== storedPayment.gateway_payment_id ||
      epayPayment.order_id !== orderId ||
      typeof epayPayment.amount !== "number" ||
      !Number.isSafeInteger(epayPayment.amount) ||
      epayPayment.amount !== expectedAmount ||
      typeof epayPayment.currency !== "string" ||
      epayPayment.currency !== storedPayment.currency ||
      epayPayment.livemode !== expectedLivemode
    ) {
      return errorResponse("ePay payment details do not match the stored order.", 502);
    }

    if (epayPayment.status === "succeeded") {
      const { error } = await adminClient.rpc("complete_featured_property_payment", {
        target_order_id: orderId,
        target_payment_id: storedPayment.gateway_payment_id,
        target_amount: epayPayment.amount / 100,
        target_currency: epayPayment.currency,
      });
      if (error) throw error;
      return statusResponse("paid");
    }

    if (
      epayPayment.status === "canceled" ||
      epayPayment.status === "expired" ||
      epayPayment.status === "failed" ||
      epayPayment.status === "refunded" ||
      epayPayment.status === "partially_refunded"
    ) {
      const targetStatus = epayPayment.status === "canceled" ? "cancelled" : "failed";
      const { error } = await adminClient.rpc("record_featured_property_payment_status", {
        target_order_id: orderId,
        target_payment_id: storedPayment.gateway_payment_id,
        target_status: targetStatus,
      });
      if (error) throw error;
      return statusResponse(targetStatus);
    }

    if (epayPayment.status === "requires_payment" || epayPayment.status === "processing") {
      return statusResponse("pending");
    }

    return errorResponse("ePay returned an unrecognized payment status.", 502);
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unable to verify the ePay payment.";
    console.error("Unable to verify ePay payment:", message);
    return errorResponse(message, 500);
  }
});

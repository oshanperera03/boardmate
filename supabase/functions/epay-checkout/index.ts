import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

type EpayPayment = {
  id?: unknown;
  status?: unknown;
  checkout_url?: unknown;
};

function getEpayApiBaseUrl(secretKey: string): string | null {
  if (secretKey.startsWith("sk_test_")) return "https://sandbox-api.epay.lk";
  if (secretKey.startsWith("sk_live_")) return "https://api.epay.lk";
  return null;
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: corsHeaders });
}

function safeCheckoutUrl(value: unknown, apiBaseUrl: string): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const expectedOrigin = apiBaseUrl.includes("sandbox-api")
      ? "https://sandbox-pay.epay.lk"
      : "https://pay.epay.lk";
    return url.origin === expectedOrigin ? url.toString() : null;
  } catch {
    return null;
  }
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
      return errorResponse("Sign in before starting an ePay checkout.", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const secretKey = Deno.env.get("EPAY_SECRET_KEY");
    const appUrlSetting = Deno.env.get("BOARDMATE_APP_URL");
    const apiBaseUrl = secretKey ? getEpayApiBaseUrl(secretKey) : null;
    if (
      !supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !secretKey ||
      !apiBaseUrl || !appUrlSetting
    ) {
      return errorResponse(
        "ePay or Supabase Edge Function settings are incomplete. Check the sandbox/live secret key and app URL.",
        500,
      );
    }

    const appOrigin = new URL(appUrlSetting);
    if (appOrigin.protocol !== "https:" && appOrigin.hostname !== "localhost") {
      return errorResponse("BOARDMATE_APP_URL must use HTTPS.", 500);
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return errorResponse("A valid JSON request body is required.", 400);
    }
    const propertyId = body.propertyId;
    const startDate = body.startDate;
    if (
      typeof propertyId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        .test(propertyId) ||
      typeof startDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate)
    ) {
      return errorResponse("A valid property and promotion start date are required.", 400);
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
    const { data: property, error: propertyError } = await adminClient
      .from("properties")
      .select("property_name")
      .eq("id", propertyId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (propertyError) throw propertyError;
    if (!property) {
      return errorResponse("The selected property could not be found.", 404);
    }

    const { data: orderRows, error: orderError } = await callerClient.rpc(
      "create_featured_property_payment",
      {
        target_property_id: propertyId,
        target_start_date: startDate,
      },
    );
    if (orderError) throw orderError;
    const order = Array.isArray(orderRows) ? orderRows[0] : orderRows;
    if (!order?.order_id || !order.amount || !order.currency) {
      throw new Error("Unable to create the ePay checkout order.");
    }

    const amount = Number(order.amount);
    const amountMinor = Math.round(amount * 100);
    const currency = String(order.currency);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || currency !== "LKR") {
      throw new Error("The stored promotion amount or currency is invalid.");
    }

    const returnUrl = new URL("/owner/featured?payment=returned", appOrigin);
    const cancelUrl = new URL("/owner/featured?payment=returned", appOrigin);
    const requestBody = {
      amount: amountMinor,
      currency,
      description: "BoardMate featured property promotion",
      order_id: String(order.order_id),
      metadata: {
        property_id: propertyId,
        promotion_start_date: String(order.start_date),
      },
      return_url: returnUrl.toString(),
      cancel_url: cancelUrl.toString(),
      expires_in_minutes: 60,
    };

    const epayResponse = await fetch(`${apiBaseUrl}/v1/payments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `featured-property-${order.order_id}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!epayResponse.ok) {
      let providerMessage = "";
      try {
        const providerError = await epayResponse.json();
        providerMessage = typeof providerError?.message === "string"
          ? providerError.message
          : typeof providerError?.error?.message === "string"
          ? providerError.error.message
          : "";
      } catch {
        providerMessage = "";
      }
      return errorResponse(
        providerMessage
          ? `ePay could not create the payment: ${providerMessage}`
          : `ePay could not create the payment (HTTP ${epayResponse.status}).`,
        502,
      );
    }

    const epayPayment = await epayResponse.json() as EpayPayment;
    const checkoutUrl = safeCheckoutUrl(epayPayment.checkout_url, apiBaseUrl);
    if (
      typeof epayPayment.id !== "string" ||
      epayPayment.status !== "requires_payment" ||
      !checkoutUrl
    ) {
      throw new Error("ePay returned an invalid payment or checkout URL.");
    }

    const { error: savePaymentError } = await adminClient.rpc(
      "record_featured_property_gateway_payment",
      {
        target_order_id: String(order.order_id),
        target_gateway_payment_id: epayPayment.id,
      },
    );
    if (savePaymentError) throw savePaymentError;

    return Response.json({ checkoutUrl }, { headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unable to start the ePay checkout.";
    console.error("Unable to start ePay checkout:", message);
    return errorResponse(message, 500);
  }
});

import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2";

type EpayEvent = {
  id?: unknown;
  type?: unknown;
  livemode?: unknown;
  environment?: unknown;
  data?: {
    object?: {
      id?: unknown;
      status?: unknown;
      amount?: unknown;
      currency?: unknown;
      order_id?: unknown;
      livemode?: unknown;
    };
  };
};

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

function verifySignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const fields = new Map<string, string>();
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    fields.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
  }

  const timestampText = fields.get("t");
  const signature = fields.get("v1");
  if (!timestampText || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const timestamp = Number(timestampText);
  if (
    !Number.isInteger(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300
  ) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestampText}.${rawBody}`)
    .digest();
  const received = new Uint8Array(
    signature.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)),
  );
  return received.length === expected.length && timingSafeEqual(expected, received);
}

function expectedEnvironment(secretKey: string): {
  environment: string;
  livemode: boolean;
} | null {
  if (secretKey.startsWith("sk_test_")) {
    return { environment: "sandbox", livemode: false };
  }
  if (secretKey.startsWith("sk_live_")) {
    return { environment: "production", livemode: true };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return textResponse("Method not allowed.", 405);

  const webhookSecret = Deno.env.get("EPAY_WEBHOOK_SECRET");
  const apiSecretKey = Deno.env.get("EPAY_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const environment = apiSecretKey ? expectedEnvironment(apiSecretKey) : null;
  if (!webhookSecret || !apiSecretKey || !environment || !supabaseUrl || !serviceRoleKey) {
    console.error("ePay webhook settings are incomplete.");
    return textResponse("Webhook settings are incomplete.", 500);
  }

  try {
    const rawBody = await req.text();
    if (!verifySignature(rawBody, req.headers.get("Epay-Signature"), webhookSecret)) {
      return textResponse("Invalid payment signature.", 400);
    }

    let event: EpayEvent;
    try {
      event = JSON.parse(rawBody) as EpayEvent;
    } catch {
      return textResponse("Invalid event body.", 400);
    }
    const eventType = typeof event.type === "string" ? event.type : "";
    const headerEventType = req.headers.get("Epay-Event-Type");
    if (headerEventType && headerEventType !== eventType) {
      return textResponse("Event type does not match the signed body.", 400);
    }
    const headerEventId = req.headers.get("Epay-Event-Id");
    if (headerEventId && headerEventId !== event.id) {
      return textResponse("Event ID does not match the signed body.", 400);
    }

    if (
      event.environment !== environment.environment ||
      event.livemode !== environment.livemode
    ) {
      return textResponse("Payment environment does not match this integration.", 400);
    }

    if (!["payment.succeeded", "payment.canceled", "payment.expired", "payment.failed"].includes(eventType)) {
      return textResponse("Event received.", 200);
    }

    const payment = event.data?.object;
    if (
      !payment ||
      typeof payment.id !== "string" ||
      typeof payment.order_id !== "string" ||
      typeof payment.amount !== "number" ||
      !Number.isSafeInteger(payment.amount) ||
      typeof payment.currency !== "string" ||
      payment.livemode !== environment.livemode
    ) {
      return textResponse("Payment details are incomplete.", 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: storedPayment, error: lookupError } = await adminClient
      .from("featured_property_payments")
      .select("amount, currency, gateway_payment_id")
      .eq("order_id", payment.order_id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!storedPayment) return textResponse("Event received.", 200);

    const storedAmountMinor = Math.round(Number(storedPayment.amount) * 100);
    if (
      storedAmountMinor !== payment.amount ||
      storedPayment.currency !== payment.currency ||
      (storedPayment.gateway_payment_id !== null &&
        storedPayment.gateway_payment_id !== payment.id)
    ) {
      return textResponse("Payment does not match the order.", 400);
    }

    if (eventType === "payment.succeeded") {
      if (payment.status !== "succeeded") {
        return textResponse("Payment status does not match the event.", 400);
      }
      const { error } = await adminClient.rpc("complete_featured_property_payment", {
        target_order_id: payment.order_id,
        target_payment_id: payment.id,
        target_amount: payment.amount / 100,
        target_currency: payment.currency,
      });
      if (error) throw error;
    } else if (eventType === "payment.canceled" || eventType === "payment.expired") {
      const expectedStatus = eventType === "payment.canceled" ? "canceled" : "expired";
      if (payment.status !== expectedStatus) {
        return textResponse("Payment status does not match the event.", 400);
      }
      const { error } = await adminClient.rpc("record_featured_property_payment_status", {
        target_order_id: payment.order_id,
        target_payment_id: payment.id,
        target_status: eventType === "payment.canceled" ? "cancelled" : "failed",
      });
      if (error) throw error;
    }

    return textResponse("Event received.", 200);
  } catch (error) {
    console.error(
      "Unable to process ePay webhook:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return textResponse("Unable to process payment event.", 500);
  }
});

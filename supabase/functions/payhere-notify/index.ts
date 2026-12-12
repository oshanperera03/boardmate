import { timingSafeEqual } from "node:crypto";
import { createHash } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2";

function md5(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex").toUpperCase();
}

function matchesSignature(expected: string, actual: string): boolean {
  if (!/^[0-9A-F]{32}$/i.test(actual)) return false;
  return timingSafeEqual(
    new TextEncoder().encode(expected.toUpperCase()),
    new TextEncoder().encode(actual.toUpperCase()),
  );
}

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return textResponse("Method not allowed.", 405);

  try {
    const merchantId = Deno.env.get("PAYHERE_MERCHANT_ID");
    const merchantSecret = Deno.env.get("PAYHERE_MERCHANT_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!merchantId || !merchantSecret || !supabaseUrl || !serviceRoleKey) {
      return textResponse("Payment notification settings are incomplete.", 500);
    }

    const form = new URLSearchParams(await req.text());
    const received = {
      merchantId: form.get("merchant_id") || "",
      orderId: form.get("order_id") || "",
      paymentId: form.get("payment_id") || "",
      amount: form.get("payhere_amount") || "",
      currency: form.get("payhere_currency") || "",
      statusCode: form.get("status_code") || "",
      signature: form.get("md5sig") || "",
    };
    if (
      received.merchantId !== merchantId ||
      !received.orderId ||
      !received.amount ||
      !/^\d+(?:\.\d{1,2})?$/.test(received.amount) ||
      !received.currency ||
      !/^(?:2|0|-1|-2|-3)$/.test(received.statusCode) ||
      !received.signature
    ) {
      return textResponse("Invalid payment notification.", 400);
    }

    const expectedSignature = md5(
      `${merchantId}${received.orderId}${received.amount}${received.currency}` +
        `${received.statusCode}${md5(merchantSecret)}`,
    );
    if (!matchesSignature(expectedSignature, received.signature)) {
      return textResponse("Invalid payment signature.", 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: payment, error: paymentError } = await adminClient
      .from("featured_property_payments")
      .select("amount, currency")
      .eq("order_id", received.orderId)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (
      !payment ||
      Number(payment.amount) !== Number(received.amount) ||
      payment.currency !== received.currency
    ) {
      return textResponse("Payment does not match the order.", 400);
    }

    const statusCode = Number(received.statusCode);
    if (statusCode === 0) return textResponse("Notification received.", 200);

    if (statusCode === 2) {
      if (!received.paymentId) {
        return textResponse("Payment ID is missing.", 400);
      }
      const { error } = await adminClient.rpc(
        "complete_featured_property_payment",
        {
          target_order_id: received.orderId,
          target_payment_id: received.paymentId,
          target_amount: Number(received.amount),
          target_currency: received.currency,
        },
      );
      if (error) throw error;
    } else {
      const status = statusCode === -1
        ? "cancelled"
        : statusCode === -3
        ? "disputed"
        : "failed";
      const { error } = await adminClient.rpc(
        "record_featured_property_payment_status",
        {
          target_order_id: received.orderId,
          target_payment_id: received.paymentId || null,
          target_status: status,
        },
      );
      if (error) throw error;
    }

    return textResponse("Notification received.", 200);
  } catch (error) {
    console.error(
      "Unable to process PayHere notification:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return textResponse("Unable to process payment notification.", 500);
  }
});

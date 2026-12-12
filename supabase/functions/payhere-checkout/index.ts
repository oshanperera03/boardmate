import { createHash } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function md5(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex").toUpperCase();
}

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: corsHeaders });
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
      return errorResponse("Sign in before starting a PayHere payment.", 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const merchantId = Deno.env.get("PAYHERE_MERCHANT_ID");
    const merchantSecret = Deno.env.get("PAYHERE_MERCHANT_SECRET");
    const appUrl = Deno.env.get("BOARDMATE_APP_URL");
    const mode = Deno.env.get("PAYHERE_MODE");
    if (
      !supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !merchantId ||
      !merchantSecret || !appUrl || (mode !== "sandbox" && mode !== "live")
    ) {
      return errorResponse(
        "PayHere or Supabase Edge Function settings are incomplete.",
        500,
      );
    }

    const appOrigin = new URL(appUrl);
    if (appOrigin.protocol !== "https:" && appOrigin.hostname !== "localhost") {
      return errorResponse("BOARDMATE_APP_URL must use HTTPS.", 500);
    }

    const body = await req.json();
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
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("full_name, email, phone_number, role, account_status")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (
      !profile || profile.role !== "owner" ||
      profile.account_status !== "active"
    ) {
      return errorResponse("An active boarding owner account is required.", 403);
    }

    const { data: property, error: propertyError } = await adminClient
      .from("properties")
      .select("property_name, location")
      .eq("id", propertyId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (propertyError) throw propertyError;
    if (!property) {
      return errorResponse("The selected property could not be found.", 404);
    }

    const fullName = String(profile.full_name || "").trim();
    const nameParts = fullName.split(/\s+/).filter(Boolean);
    const firstName = nameParts.shift() || "Boarding";
    const lastName = nameParts.join(" ") || "Owner";
    const email = String(profile.email || user.email || "").trim();
    const phone = String(profile.phone_number || "").trim();
    const location = property.location as { address?: unknown; city?: unknown } | null;
    const address = String(location?.address || location?.city || "").trim();
    const city = String(location?.city || "").trim();
    if (!email.includes("@") || !/^[+\d\s()-]{9,20}$/.test(phone) || !city) {
      return errorResponse(
        "Add a valid email, phone number, and property city to your profile/property before paying.",
        400,
      );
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
      throw new Error("Unable to create the PayHere checkout order.");
    }

    const amount = Number(order.amount).toFixed(2);
    const currency = String(order.currency);
    const hashedSecret = md5(merchantSecret);
    const hash = md5(`${merchantId}${order.order_id}${amount}${currency}${hashedSecret}`);
    const returnUrl = new URL("/owner/featured", appOrigin);
    returnUrl.searchParams.set("payment", "returned");
    returnUrl.searchParams.set("order_id", order.order_id);
    const cancelUrl = new URL("/owner/featured", appOrigin);
    cancelUrl.searchParams.set("payment", "cancelled");
    cancelUrl.searchParams.set("order_id", order.order_id);

    const fields = {
      merchant_id: merchantId,
      return_url: returnUrl.toString(),
      cancel_url: cancelUrl.toString(),
      notify_url: `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/payhere-notify`,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      address,
      city,
      country: "Sri Lanka",
      order_id: String(order.order_id),
      items: `BoardMate property promotion - ${String(property.property_name)}`,
      currency,
      amount,
      hash,
    };

    return Response.json({
      actionUrl: mode === "sandbox"
        ? "https://sandbox.payhere.lk/pay/checkout"
        : "https://www.payhere.lk/pay/checkout",
      fields,
    }, { headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unable to start the PayHere checkout.";
    return errorResponse(message, 500);
  }
});

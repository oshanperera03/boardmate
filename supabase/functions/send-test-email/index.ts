import { createClient } from "npm:@supabase/supabase-js@2";
import { Resend } from "npm:resend";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      return Response.json(
        { error: "RESEND_API_KEY is not configured." },
        { status: 500, headers: corsHeaders },
      );
    }

    const authorization = req.headers.get("Authorization");
    if (!authorization) {
      return Response.json(
        { error: "Authorization is required." },
        { status: 401, headers: corsHeaders },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      return Response.json(
        { error: "Supabase Edge Function environment is incomplete." },
        { status: 500, headers: corsHeaders },
      );
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const {
      data: { user },
      error: userError,
    } = await callerClient.auth.getUser();
    if (userError || !user) {
      return Response.json(
        { error: "The signed-in session is invalid." },
        { status: 401, headers: corsHeaders },
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);
    const { data: callerProfile, error: profileError } = await adminClient
      .from("profiles")
      .select("role, account_status")
      .eq("id", user.id)
      .maybeSingle();
    if (
      profileError ||
      callerProfile?.role !== "admin" ||
      callerProfile.account_status !== "active"
    ) {
      return Response.json(
        { error: "Administrator access is required." },
        { status: 403, headers: corsHeaders },
      );
    }

    const body = await req.json();
    const type = body.type;
    const resend = new Resend(resendApiKey);
    const from =
      Deno.env.get("RESEND_FROM_EMAIL") ||
      "BoardMate <onboarding@resend.dev>";

    if (type === "test") {
      const recipient = body.to;
      if (typeof recipient !== "string" || !recipient.includes("@")) {
        return Response.json(
          { error: "A valid recipient email address is required." },
          { status: 400, headers: corsHeaders },
        );
      }
      const { data, error } = await resend.emails.send({
        from,
        to: [recipient],
        subject: "BoardMate email test",
        html: "<h1>BoardMate email integration</h1><p>Resend is working.</p>",
      });
      if (error) {
        return Response.json(
          { error: error.message },
          { status: 400, headers: corsHeaders },
        );
      }
      return Response.json({ success: true, data }, { headers: corsHeaders });
    }

    if (type === "owner_approved") {
      const recipient = body.email;
      const fullName =
        typeof body.fullName === "string" && body.fullName.trim()
          ? body.fullName.trim()
          : "Boarding owner";
      if (typeof recipient !== "string" || !recipient.includes("@")) {
        return Response.json(
          { error: "A valid owner email address is required." },
          { status: 400, headers: corsHeaders },
        );
      }

      const appUrl =
        Deno.env.get("BOARDMATE_APP_URL") ||
        "https://boardmate.vercel.app";
      const { data, error } = await resend.emails.send({
        from,
        to: [recipient],
        subject: "Your BoardMate owner account has been approved",
        html: `
          <div style="font-family:Arial,sans-serif;color:#1e293b">
            <h1 style="color:#183b63">Your owner account is approved</h1>
            <p>Hello ${fullName},</p>
            <p>Your BoardMate owner account has been approved. You can now register properties and rooms and manage booking requests.</p>
            <p><a href="${appUrl}/owner" style="display:inline-block;background:#183b63;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Open owner dashboard</a></p>
          </div>
        `,
      });
      if (error) {
        return Response.json(
          { error: error.message },
          { status: 400, headers: corsHeaders },
        );
      }
      return Response.json({ success: true, data }, { headers: corsHeaders });
    }

    return Response.json(
      { error: "Unsupported email type." },
      { status: 400, headers: corsHeaders },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to send email.";
    return Response.json(
      { error: message },
      { status: 500, headers: corsHeaders },
    );
  }
});

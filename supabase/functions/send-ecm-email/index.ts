/* [RESTORE NOTE: Missing lines 1-124 not in session logs] */

  try {
    const payload: SendEmailPayload = await req.json();
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const isAuthEmail = payload.email_type === "signup_verification";
    const baseFrom = isAuthEmail
      ? Deno.env.get("ECM_AUTH_FROM_EMAIL") || "SaaSTaxCalc Account <auth@saastaxcalc.com>"
      : Deno.env.get("ECM_FROM_EMAIL") ||
        Deno.env.get("RESEND_FROM_EMAIL") ||
        "SaaSTaxCalc Compliance <certs@saastaxcalc.com>";
    const senderAddr = extractEmailAddress(baseFrom);
    const cleanCompany = (payload.sender_company || "").replace(/[<>"\r\n]/g, "").trim();

    // Default sender title: clean business name directly ("Aqua Bottle <certs@saastaxcalc.com>")
    const displayName = payload.sender_display_name
      ? payload.sender_display_name.replace(/[<>"\r\n]/g, "").trim()
      : cleanCompany;

    const fromEmail = !isAuthEmail && displayName
      ? `${displayName} <${senderAddr}>`
      : baseFrom;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    let finalSubject = payload.subject || "SaaSTaxCalc Notification";
    let finalText = payload.body_text || "";
    let finalHtml = payload.body_html || "";

    if (isAuthEmail) {
      const code = (payload.verification_code || "").trim();
      if (!/^\d{6}$/.test(code)) {
        return new Response(
          JSON.stringify({ ok: false, error: "Invalid 6-digit verification code." }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
        );
      }
      const otpMail = buildSignupOtpEmail({
        code,
        userName: payload.user_name,
        companyName: payload.recipient_company,
      });
      finalSubject = otpMail.subject;
      finalText = otpMail.text;
      finalHtml = otpMail.html;
    } else if (!finalHtml) {
      finalHtml = buildDefaultHtml(finalText);
    }

    const ccList = isAuthEmail
      ? []
      : (payload.cc_emails || [])
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e && e.includes("@") && e !== payload.recipient_email.trim().toLowerCase());

    let providerMessageId: string | null = null;
    let deliveryStatus: "sent" | "simulated" | "failed" = "simulated";
    let errorDetail: string | null = null;

    if (resendKey) {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.recipient_email],
          ...(ccList.length > 0 ? { cc: ccList } : {}),
          reply_to: payload.reply_to?.trim() || senderAddr,
          subject: finalSubject,
          text: finalText,
          html: finalHtml,
          headers: {
            "X-Entity-Ref-ID": `${payload.email_type}-${Date.now()}`,
          },
        }),
      });

      const resendJson = await resendRes.json();
      if (resendRes.ok && resendJson?.id) {
        providerMessageId = resendJson.id;
        deliveryStatus = "sent";
      } else {
        deliveryStatus = "failed";
        errorDetail = resendJson?.message || "Resend API error";
      }
    }

/* [RESTORE NOTE: Missing lines 216-273 not in session logs] */

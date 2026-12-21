// Supabase Edge Function: Certificate OCR Validation + Cross-Device Cloud Sync & Portal Storage
// Deploy with: supabase functions deploy validate-certificate --no-verify-jwt
// Required secret for AI OCR: GEMINI_API_KEY (Cloud Sync uses built-in SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ValidateRequest {
  action?:
    | "sync_workspace_save"
    | "sync_workspace_load"
    | "submit_portal_certificate"
    | "check_portal_token";
  // Cloud workspace sync fields
  org_email?: string;
  org_id?: string;
  workspace_json?: Record<string, unknown>;
  upload_tokens?: string[];
  // Cross-device buyer portal fields
  upload_token?: string;
  buyer_email?: string;
  file_name?: string;
  mime_type?: string;
  file_size_bytes?: number;
  file_data_url?: string;
  certificate_json?: Record<string, unknown>;
  // Gemini OCR fields
  file_base64?: string;
  expected_state?: string;
  expected_form?: string;
}

function decodeDataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const idx = dataUrl.indexOf(",");
    if (idx === -1) return null;
    const b64 = dataUrl.slice(idx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body: ValidateRequest = await req.json();
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    // =========================================================================
    // ACTION 1: Save Workspace Snapshot to Supabase Postgres
    // =========================================================================
    if (body.action === "sync_workspace_save") {
      if (!supabaseUrl || !serviceRoleKey || !body.org_email || !body.workspace_json) {
        return new Response(JSON.stringify({ ok: false, error: "Missing workspace payload." }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      const { error } = await supabase.from("ecm_workspace_snapshots").upsert(
        {
          org_email: body.org_email.trim().toLowerCase(),
          org_id: body.org_id || "org",
          workspace_json: body.workspace_json,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "org_email" }
      );
      if (error) throw error;
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // =========================================================================
    // ACTION 2: Load Workspace Snapshot + Merge Cross-Device Buyer Uploads
    // =========================================================================
    if (body.action === "sync_workspace_load") {
      if (!supabaseUrl || !serviceRoleKey || !body.org_email) {
        return new Response(JSON.stringify({ ok: false, error: "Missing org_email." }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      const cleanEmail = body.org_email.trim().toLowerCase();

      const { data: snap } = await supabase
        .from("ecm_workspace_snapshots")
        .select("workspace_json, updated_at")
        .eq("org_email", cleanEmail)
        .maybeSingle();

      const tokensSet = new Set<string>(body.upload_tokens || []);
      const snapCustomers = (snap?.workspace_json as { customers?: { uploadToken?: string }[] } | null)?.customers || [];
      for (const c of snapCustomers) {
        if (c?.uploadToken) tokensSet.add(c.uploadToken);
      }

      const tokenList = Array.from(tokensSet);
      const submissions: Record<string, unknown>[] = [];

      if (tokenList.length > 0) {
        const { data: rows } = await supabase
          .from("ecm_portal_submissions")
          .select("*")
          .in("upload_token", tokenList);

        for (const row of rows || []) {
          let fileDataUrl: string | undefined = undefined;
          if (row.storage_path) {
            const { data: blob } = await supabase.storage
              .from("ecm-certificates")
              .download(row.storage_path);
            if (blob) {
              const arrBuf = await blob.arrayBuffer();
              const b64 = uint8ArrayToBase64(new Uint8Array(arrBuf));
              fileDataUrl = `data:${row.mime_type || "application/pdf"};base64,${b64}`;
            }
          }
          submissions.push({
            upload_token: row.upload_token,
            buyer_email: row.buyer_email,
            submitted_at: row.submitted_at,
            certificate: {
              ...(row.certificate_json || {}),
              ...(fileDataUrl ? { fileDataUrl } : {}),
            },
          });
        }
      }

      return new Response(
        JSON.stringify({
          ok: true,
          workspace_json: snap?.workspace_json || null,
          updated_at: snap?.updated_at || null,
          portal_submissions: submissions,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // =========================================================================
    // ACTION 3: Check Server-Side Single-Use Lock for Buyer Portal Token
    // =========================================================================
    if (body.action === "check_portal_token") {
      if (!supabaseUrl || !serviceRoleKey || !body.upload_token) {
        return new Response(JSON.stringify({ ok: true, used: false }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      const { data: existing } = await supabase
        .from("ecm_portal_submissions")
        .select("submitted_at")
        .eq("upload_token", body.upload_token)
        .maybeSingle();

      return new Response(
        JSON.stringify({
          ok: true,
          used: Boolean(existing),
          submitted_at: existing?.submitted_at || null,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // =========================================================================
    // ACTION 4: Submit Buyer Certificate from Any Device -> Storage + DB Lock
    // =========================================================================
    if (body.action === "submit_portal_certificate") {
      if (!supabaseUrl || !serviceRoleKey || !body.upload_token || !body.certificate_json) {
        return new Response(JSON.stringify({ ok: false, error: "Missing submission fields." }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        });
      }
      const supabase = createClient(supabaseUrl, serviceRoleKey);

      const { data: already } = await supabase
        .from("ecm_portal_submissions")
        .select("submitted_at")
        .eq("upload_token", body.upload_token)
        .maybeSingle();

      if (already) {
        return new Response(
          JSON.stringify({
            ok: false,
            already_used: true,
            submitted_at: already.submitted_at,
            error: "This one-time upload link was already used.",
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 409 }
        );
      }

      let storagePath: string | null = null;
      if (body.file_data_url) {
        const bytes = decodeDataUrlToUint8Array(body.file_data_url);
        if (bytes && bytes.length > 0) {
          const safeName = (body.file_name || "certificate.pdf").replace(/[^a-zA-Z0-9._-]+/g, "_");
          storagePath = `portal/${body.upload_token}/${Date.now()}_${safeName}`;
          const { error: upErr } = await supabase.storage
            .from("ecm-certificates")
            .upload(storagePath, bytes, {
              contentType: body.mime_type || "application/pdf",
              upsert: true,
            });
          if (upErr) {
            console.warn("Storage upload warning:", upErr.message);
            storagePath = null;
          }
        }
      }

      const certWithoutHeavyData = { ...body.certificate_json };
      if (storagePath) {
        delete certWithoutHeavyData.fileDataUrl;
      }

      const submittedAt = new Date().toISOString();
      const { error: insErr } = await supabase.from("ecm_portal_submissions").insert({
        upload_token: body.upload_token,
        buyer_email: (body.buyer_email || "").trim().toLowerCase(),
        file_name: body.file_name || "certificate.pdf",
        mime_type: body.mime_type || "application/pdf",
        file_size_bytes: body.file_size_bytes || 0,
        storage_path: storagePath,
        certificate_json: certWithoutHeavyData,
        submitted_at: submittedAt,
      });
      if (insErr) throw insErr;

      return new Response(
        JSON.stringify({ ok: true, storage_path: storagePath, submitted_at: submittedAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // =========================================================================
    // DEFAULT ACTION: Gemini 2.5 Flash OCR Certificate Extraction
    // =========================================================================
    const geminiKey = Deno.env.get("GEMINI_API_KEY");

    if (!geminiKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          mode: "deterministic_only",
          message: "GEMINI_API_KEY not configured; falling back to deterministic validation.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    const prompt = `Extract sales tax exemption certificate fields from this document and return STRICT JSON ONLY with these exact keys:
{
  "buyer_legal_name": string | null,
  "seller_name": string | null,
  "state_code": string | null (2-letter US state abbreviation),
  "form_number": string | null (e.g. "CDTFA-400-DP", "CDTFA-230-M", "ST-120", "01-339", "DR-13", "Negotiated MSA"),
  "tax_id": string | null (state sales tax permit, resale number, or FEIN),
  "has_signature": boolean,
  "signed_date": string | null (YYYY-MM-DD),
  "expiration_date": string | null (YYYY-MM-DD)
}
Expected state: ${body.expected_state}. Expected form: ${body.expected_form || "Any valid exemption form"}. Return null for any field not clearly visible. Do not guess.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: body.mime_type || "application/pdf",
                    data: body.file_base64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0,
          },
        }),
      }
    );

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const extracted = JSON.parse(rawText);

    return new Response(
      JSON.stringify({ ok: true, mode: "gemini_vision", extracted }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
    );
  }
});

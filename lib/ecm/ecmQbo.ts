import crypto from "crypto";

export interface QboTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  x_refresh_token_expires_in?: number;
  token_type?: string;
}

export interface QboCustomerRecord {
  Id: string;
  SyncToken: string;
  DisplayName?: string;
  CompanyName?: string;
  PrimaryEmailAddr?: { Address?: string };
  BillAddr?: { CountrySubDivisionCode?: string; PostalCode?: string };
  Taxable?: boolean;
  ResaleNum?: string;
  Active?: boolean;
}

export function getIntuitConfig(origin?: string) {
  const clientId = (process.env.INTUIT_CLIENT_ID || "").trim();
  const clientSecret = (process.env.INTUIT_CLIENT_SECRET || "").trim();
  const envRedirect = (process.env.INTUIT_REDIRECT_URI || "").trim();
  const redirectUri =
    envRedirect ||
    (origin ? `${origin.replace(/\/+$/, "")}/api/ecm/integrations/qbo/callback/` : "");
  const isSandbox = (process.env.INTUIT_ENVIRONMENT || "production").trim().toLowerCase() === "sandbox";

  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
    isSandbox,
    apiBase: isSandbox
      ? "https://sandbox-quickbooks.api.intuit.com"
      : "https://quickbooks.api.intuit.com",
  };
}

export function buildQboAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://appcenter.intuit.com/connect/oauth2");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "com.intuit.quickbooks.accounting");
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeQboAuthCode(params: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<QboTokenResponse> {
  const basic = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64");
  const res = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: params.code,
      redirect_uri: params.redirectUri,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Intuit token exchange failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as QboTokenResponse;
}

export async function refreshQboAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<QboTokenResponse> {
  const basic = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString("base64");
  const res = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: params.refreshToken,
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Intuit token refresh failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as QboTokenResponse;
}

export async function fetchQboCompanyName(params: {
  apiBase: string;
  realmId: string;
  accessToken: string;
}): Promise<string> {
  const res = await fetch(
    `${params.apiBase}/v3/company/${encodeURIComponent(params.realmId)}/companyinfo/${encodeURIComponent(params.realmId)}?minorversion=73`,
    {
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: "application/json",
      },
    }
  );
  if (!res.ok) return `QuickBooks Realm ${params.realmId}`;
  const data = (await res.json()) as { CompanyInfo?: { CompanyName?: string } };
  return data?.CompanyInfo?.CompanyName || `QuickBooks Realm ${params.realmId}`;
}

export async function queryQboCustomers(params: {
  apiBase: string;
  realmId: string;
  accessToken: string;
  maxResults?: number;
}): Promise<QboCustomerRecord[]> {
  const limit = Math.min(Math.max(params.maxResults ?? 200, 1), 1000);
  const query = encodeURIComponent(`SELECT * FROM Customer WHERE Active = true MAXRESULTS ${limit}`);
  const res = await fetch(
    `${params.apiBase}/v3/company/${encodeURIComponent(params.realmId)}/query?query=${query}&minorversion=73`,
    {
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: "application/json",
      },
    }
  );
  if (!res.ok) {
    const tid = res.headers.get("intuit_tid") || "none";
    const text = await res.text().catch(() => "");
    throw new Error(`QuickBooks customer query failed (${res.status}, intuit_tid=${tid}): ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as { QueryResponse?: { Customer?: QboCustomerRecord[] } };
  return Array.isArray(data?.QueryResponse?.Customer) ? data.QueryResponse!.Customer! : [];
}

export async function pushQboCustomerExemption(params: {
  apiBase: string;
  realmId: string;
  accessToken: string;
  customer: QboCustomerRecord;
  resaleNum: string;
  taxable: boolean;
}): Promise<boolean> {
  const res = await fetch(
    `${params.apiBase}/v3/company/${encodeURIComponent(params.realmId)}/customer?minorversion=73`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        Id: params.customer.Id,
        SyncToken: params.customer.SyncToken,
        sparse: true,
        Taxable: params.taxable,
        ...(params.resaleNum ? { ResaleNum: params.resaleNum.slice(0, 15) } : {}),
      }),
    }
  );
  if (!res.ok) {
    const tid = res.headers.get("intuit_tid") || "none";
    console.warn(`[ecmQbo] Customer update failed (${res.status}, intuit_tid=${tid}) for QBO Id=${params.customer.Id}`);
  }
  return res.ok;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function generateOrgApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const rawKey = `stc_live_${crypto.randomBytes(24).toString("base64url")}`;
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: rawKey.slice(0, 16),
  };
}

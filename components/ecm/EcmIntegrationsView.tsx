"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
} from "lucide-react";
import { EcmWorkspaceState } from "@/lib/ecm/ecmTypes";
import {
  downloadNetSuiteEntitiesCsv,
  downloadQuickBooksCustomersCsv,
  downloadTallyLedgersXml,
} from "@/lib/ecm/ecmErpExports";
import { TAX_RULESET_VERSION } from "@/lib/tax/taxRuleset";

interface SyncLogItem {
  id: string;
  provider: string;
  direction: string;
  status: string;
  customersPulled: number;
  customersPushed: number;
  flaggedCount: number;
  summary: string;
  createdAt: string;
}

interface IntegrationStatusResponse {
  ok: boolean;
  ruleset?: { version: string; effectiveDate: string };
  qbo?: {
    oauthConfigured: boolean;
    environment: "sandbox" | "production";
    status: string;
    realmId: string | null;
    companyName: string | null;
    lastSyncedAt: string | null;
  };
  apiWebhook?: {
    hasApiKey: boolean;
    apiKeyPrefix: string | null;
    webhookUrl: string;
    hasWebhookSecret: boolean;
  };
  betaStatuses?: Record<string, string>;
  syncLogs?: SyncLogItem[];
}

export interface EcmIntegrationsViewProps {
  ws: EcmWorkspaceState;
  canManageTeam: boolean;
  canManageCustomers: boolean;
  isTryMode?: boolean;
  onOpenVault: () => void;
  onToast: (msg: string) => void;
}

function QuickBooksIcon() {
  return (
    <span className="ecm2-int-icon qbo" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle cx="9.2" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M13.4 8.5v9"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="15.2" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M11 6.5v9"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function NetSuiteIcon() {
  return (
    <span className="ecm2-int-icon netsuite" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect
          x="3.5"
          y="4.5"
          width="17"
          height="15"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <path
          d="M8.5 15.5v-7l7 7v-7"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function TallyPrimeIcon() {
  return (
    <span className="ecm2-int-icon tally" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M5 6.5h14M12 6.5v11.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M6.5 11.5h3.2M14.3 11.5h3.2M14.3 15h3.2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function SapIcon() {
  return (
    <span className="ecm2-int-icon sap" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M3.5 7.5h17l-4.2 9H3.5v-9z"
          fill="#d9e4dc"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M7 11.8h4.5M7 14.2h2.8"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

function ApiWebhookIcon() {
  return (
    <span className="ecm2-int-icon api" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <circle cx="8" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M11 12h9M17 12v2.6M19.5 12v1.8"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function EcmIntegrationsView({
  ws,
  canManageTeam,
  canManageCustomers,
  isTryMode,
  onToast,
}: EcmIntegrationsViewProps) {
  const [statusData, setStatusData] = useState<IntegrationStatusResponse | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connectingQbo, setConnectingQbo] = useState(false);
  const [showDeveloperPanel, setShowDeveloperPanel] = useState(false);
  const [generatedApiKey, setGeneratedApiKey] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [generatingKey, setGeneratingKey] = useState(false);

  const loadStatus = useCallback(async () => {
    if (isTryMode) return;
    try {
      const res = await fetch(
        `/api/ecm/integrations/status/?org_id=${encodeURIComponent(ws.org.id)}`,
        { credentials: "same-origin" }
      );
      if (res.ok) {
        const data = (await res.json()) as IntegrationStatusResponse;
        setStatusData(data);
        if (data.apiWebhook?.webhookUrl !== undefined) {
          setWebhookUrl(data.apiWebhook.webhookUrl);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [isTryMode, ws.org.id]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qboState = params.get("qbo");
    if (qboState === "connected") {
      onToast("QuickBooks Online is now connected.");
    } else if (qboState === "unconfigured") {
      onToast("QuickBooks Online is not configured on this server yet.");
    } else if (qboState === "error" || qboState === "invalid_state") {
      onToast("QuickBooks connection didn't go through. Please try again.");
    }
  }, [onToast]);

  const handleConnectQbo = async () => {
    if (isTryMode) {
      onToast("Create a free workspace to connect your QuickBooks Online account.");
      return;
    }
    setConnectingQbo(true);
    try {
      const res = await fetch(
        `/api/ecm/integrations/qbo/connect/?org_id=${encodeURIComponent(ws.org.id)}`,
        { credentials: "same-origin" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        authUrl?: string;
        error?: string;
      };
      if (data.ok && data.authUrl) {
        window.location.href = data.authUrl;
        return;
      }
      onToast(data.error || "QuickBooks Online connection isn't available right now.");
    } catch {
      onToast("Couldn't reach QuickBooks right now. Please try again.");
    } finally {
      setConnectingQbo(false);
    }
  };

  const handleRunQboSync = async (mode: "live" | "preview") => {
    if (isTryMode) {
      onToast(
        `Check complete: ${ws.customers.length} customers reviewed against Ruleset ${TAX_RULESET_VERSION}.`
      );
      return;
    }
    setSyncing(true);
    try {
      const res = await fetch("/api/ecm/integrations/qbo/sync/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orgId: ws.org.id, mode }),
      });
      const data = (await res.json()) as { ok?: boolean; summary?: string; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "Sync didn't finish. Please try again.");
        return;
      }
      onToast(data.summary || "Sync complete.");
      await loadStatus();
    } catch {
      onToast("Couldn't complete the sync request.");
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnectQbo = async () => {
    try {
      const res = await fetch("/api/ecm/integrations/qbo/disconnect/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orgId: ws.org.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok === false) {
        onToast(data.error || "Couldn't disconnect QuickBooks right now.");
        return;
      }
      onToast("QuickBooks Online disconnected.");
      await loadStatus();
    } catch {
      onToast("Couldn't disconnect QuickBooks right now.");
    }
  };

  const handleGenerateApiKey = async () => {
    if (isTryMode) {
      onToast("Create a workspace to generate an API key.");
      return;
    }
    setGeneratingKey(true);
    try {
      const res = await fetch("/api/ecm/integrations/api-keys/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orgId: ws.org.id, action: "generate_key" }),
      });
      const data = (await res.json()) as { ok?: boolean; apiKey?: string; error?: string };
      if (!res.ok || !data.ok || !data.apiKey) {
        onToast(data.error || "Couldn't create an API key right now.");
        return;
      }
      setGeneratedApiKey(data.apiKey);
      onToast("API key created. Copy it now—we only show it once.");
      await loadStatus();
    } catch {
      onToast("Couldn't create an API key right now.");
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTryMode) {
      onToast("Create a workspace to save a webhook URL.");
      return;
    }
    setSavingWebhook(true);
    try {
      const res = await fetch("/api/ecm/integrations/api-keys/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orgId: ws.org.id, action: "save_webhook", webhookUrl }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || "Couldn't save that webhook URL.");
        return;
      }
      onToast("Webhook URL saved.");
      await loadStatus();
    } catch {
      onToast("Couldn't save that webhook URL.");
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleRequestBeta = async (provider: "netsuite" | "sap" | "tally") => {
    if (isTryMode) {
      onToast("Create a workspace to request direct sync.");
      return;
    }
    const labels: Record<"netsuite" | "sap" | "tally", string> = {
      netsuite: "Oracle NetSuite",
      sap: "SAP S/4HANA & B1",
      tally: "TallyPrime",
    };
    try {
      const res = await fetch("/api/ecm/integrations/api-keys/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ orgId: ws.org.id, action: "request_beta", provider }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok === false) {
        onToast(data.error || "Couldn't submit your request right now.");
        return;
      }
      onToast(`You're on the early-access list for ${labels[provider]}.`);
      await loadStatus();
    } catch {
      onToast("Couldn't submit your request right now.");
    }
  };

  const qboConnected = statusData?.qbo?.status === "connected";
  const oauthConfigured = Boolean(statusData?.qbo?.oauthConfigured);
  const qboIsSandbox = statusData?.qbo?.environment === "sandbox";
  const qboProductionReady = oauthConfigured && !qboIsSandbox;
  const apiPrefix = statusData?.apiWebhook?.apiKeyPrefix;
  const betaStatuses = statusData?.betaStatuses || {};
  const syncLogs = statusData?.syncLogs || [];

  const copyText = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    onToast(`${label} copied.`);
  };

  const qboCsvIsPrimary = !qboConnected && !qboProductionReady;

  return (
    <div className="ecm2-int-wrap">
      {/* Page Header */}
      <div className="ecm2-page-head">
        <div className="ecm2-page-title-group">
          <h1 className="ecm2-page-title">Accounting &amp; Integrations</h1>
          <p className="ecm2-page-subtitle">
            Move customer exemption records into your accounting software, or connect your own billing tool.
          </p>
        </div>
        <span className="ecm2-int-ruleset-pill">
          <span className="ecm2-int-ruleset-dot" aria-hidden="true" />
          Tax rules {TAX_RULESET_VERSION}
        </span>
      </div>

      {/* Featured Connector: QuickBooks Online */}
      <section className="ecm2-int-featured" aria-label="QuickBooks Online">
        <div className="ecm2-int-featured-top">
          <div className="ecm2-int-brand-head">
            <QuickBooksIcon />
            <div>
              <h2 className="ecm2-int-brand-title">QuickBooks Online</h2>
              <div className="ecm2-int-brand-meta">Direct sync, CSV export, and missing-certificate check</div>
            </div>
          </div>
          <span
            className={`ecm2-int-pill ${
              qboConnected ? "live" : qboProductionReady ? "ready" : "file"
            }`}
          >
            {qboConnected
              ? "Connected"
              : qboProductionReady
                ? "Ready to connect"
                : "CSV ready"}
          </span>
        </div>

        <p className="ecm2-int-desc">
          Sync customer tax status and resale numbers straight to QuickBooks Online, download a
          ready-to-import CSV, or run a quick check to see which accounts still need valid certificates.
        </p>

        {qboConnected && statusData?.qbo?.companyName && (
          <div className="ecm2-int-connected-bar">
            <span className="ecm2-int-connected-dot" aria-hidden="true" />
            Connected to {statusData.qbo.companyName}
          </div>
        )}

        <div className="ecm2-int-actions">
          {!qboConnected ? (
            qboProductionReady && (
              <button
                type="button"
                className="ecm2-act-btn primary"
                disabled={connectingQbo || !canManageTeam}
                onClick={() => void handleConnectQbo()}
              >
                <Link2 size={14} /> {connectingQbo ? "Connecting..." : "Connect QuickBooks"}
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                className="ecm2-act-btn primary"
                disabled={syncing || !canManageCustomers}
                onClick={() => void handleRunQboSync("live")}
              >
                <RefreshCw size={14} /> {syncing ? "Syncing..." : "Sync now"}
              </button>
              {canManageTeam && (
                <button
                  type="button"
                  className="ecm2-act-btn"
                  onClick={() => void handleDisconnectQbo()}
                >
                  Disconnect
                </button>
              )}
            </>
          )}

          <button
            type="button"
            className={qboCsvIsPrimary ? "ecm2-act-btn primary" : "ecm2-act-btn"}
            onClick={() => {
              downloadQuickBooksCustomersCsv(ws.customers);
              onToast("QuickBooks CSV downloaded.");
            }}
          >
            <Download size={14} /> Download CSV
          </button>

          <button
            type="button"
            className="ecm2-act-btn"
            disabled={syncing}
            onClick={() => void handleRunQboSync("preview")}
          >
            <CheckCircle2 size={14} /> Check missing certs
          </button>
        </div>
      </section>

      {/* Other Accounting & ERP Tools */}
      <div className="ecm2-int-grid">
        {/* Oracle NetSuite */}
        <article className="ecm2-int-card">
          <div className="ecm2-int-card-head">
            <div className="ecm2-int-brand-head">
              <NetSuiteIcon />
              <div>
                <h2 className="ecm2-int-brand-title">Oracle NetSuite</h2>
                <div className="ecm2-int-brand-meta">Entity tax export</div>
              </div>
            </div>
            <span
              className={`ecm2-int-pill ${
                betaStatuses.netsuite === "beta_requested" ? "requested" : "file"
              }`}
            >
              {betaStatuses.netsuite === "beta_requested" ? "Requested" : "CSV ready"}
            </span>
          </div>

          <p className="ecm2-int-desc">
            Download a NetSuite-ready entity CSV with resale numbers, covered states, and expiration
            dates.
          </p>

          <div className="ecm2-int-actions">
            <button
              type="button"
              className="ecm2-act-btn"
              onClick={() => {
                downloadNetSuiteEntitiesCsv(ws.customers);
                onToast("NetSuite CSV downloaded.");
              }}
            >
              <Download size={14} /> Download CSV
            </button>
            {betaStatuses.netsuite !== "beta_requested" && (
              <button
                type="button"
                className="ecm2-act-btn"
                onClick={() => void handleRequestBeta("netsuite")}
              >
                Request direct sync
              </button>
            )}
          </div>
        </article>

        {/* TallyPrime */}
        <article className="ecm2-int-card">
          <div className="ecm2-int-card-head">
            <div className="ecm2-int-brand-head">
              <TallyPrimeIcon />
              <div>
                <h2 className="ecm2-int-brand-title">TallyPrime</h2>
                <div className="ecm2-int-brand-meta">Sundry Debtors XML</div>
              </div>
            </div>
            <span
              className={`ecm2-int-pill ${
                betaStatuses.tally === "beta_requested" ? "requested" : "file"
              }`}
            >
              {betaStatuses.tally === "beta_requested" ? "Requested" : "XML ready"}
            </span>
          </div>

          <p className="ecm2-int-desc">
            Download a TallyPrime Ledger XML file with exemption status and Tax IDs, ready to import
            into Sundry Debtors.
          </p>

          <div className="ecm2-int-actions">
            <button
              type="button"
              className="ecm2-act-btn"
              onClick={() => {
                downloadTallyLedgersXml(ws.customers);
                onToast("TallyPrime XML downloaded.");
              }}
            >
              <Download size={14} /> Download XML
            </button>
            {betaStatuses.tally !== "beta_requested" && (
              <button
                type="button"
                className="ecm2-act-btn"
                onClick={() => void handleRequestBeta("tally")}
              >
                Request direct sync
              </button>
            )}
          </div>
        </article>

        {/* SAP S/4HANA & B1 */}
        <article className="ecm2-int-card">
          <div className="ecm2-int-card-head">
            <div className="ecm2-int-brand-head">
              <SapIcon />
              <div>
                <h2 className="ecm2-int-brand-title">SAP S/4HANA &amp; B1</h2>
                <div className="ecm2-int-brand-meta">Billing workflow lookup</div>
              </div>
            </div>
            <span
              className={`ecm2-int-pill ${
                betaStatuses.sap === "beta_requested" ? "requested" : "file"
              }`}
            >
              {betaStatuses.sap === "beta_requested" ? "Requested" : "API ready"}
            </span>
          </div>

          <p className="ecm2-int-desc">
            Check customer exemption status and state law citations from SAP billing workflows using
            our API or webhooks.
          </p>

          <div className="ecm2-int-actions">
            <button
              type="button"
              className="ecm2-act-btn"
              onClick={() => setShowDeveloperPanel(true)}
            >
              <KeyRound size={14} /> Set up API
            </button>
            {betaStatuses.sap !== "beta_requested" && (
              <button
                type="button"
                className="ecm2-act-btn"
                onClick={() => void handleRequestBeta("sap")}
              >
                Request direct sync
              </button>
            )}
          </div>
        </article>
      </div>

      {/* Collapsible API & Webhooks Card */}
      <section className="ecm2-int-dev-card" aria-label="API and Webhooks">
        <button
          type="button"
          className="ecm2-int-dev-toggle"
          aria-expanded={showDeveloperPanel}
          onClick={() => setShowDeveloperPanel((prev) => !prev)}
        >
          <div className="ecm2-int-brand-head">
            <ApiWebhookIcon />
            <div>
              <div className="ecm2-int-brand-title">API &amp; Webhooks</div>
              <div className="ecm2-int-brand-meta">
                Connect your own billing or ERP system to check exemption status automatically.
              </div>
            </div>
          </div>
          <span className="ecm2-int-dev-chevron" aria-hidden="true">
            {showDeveloperPanel ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </span>
        </button>

        {showDeveloperPanel && (
          <div className="ecm2-int-dev-body">
            <div className="ecm2-int-key-row">
              <button
                type="button"
                className="ecm2-act-btn primary"
                disabled={generatingKey || !canManageTeam}
                onClick={() => void handleGenerateApiKey()}
              >
                <KeyRound size={14} />{" "}
                {generatingKey
                  ? "Creating key..."
                  : apiPrefix
                    ? "Replace API key"
                    : "Create API key"}
              </button>
              {apiPrefix && !generatedApiKey && (
                <span className="ecm2-int-key-prefix">
                  Active key starts with <code>{apiPrefix}...</code>
                </span>
              )}
            </div>

            {generatedApiKey && (
              <div className="ecm2-int-key-reveal">
                <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                  <div className="ecm2-int-key-reveal-note">
                    Copy this key now—for your security, we only show it once.
                  </div>
                  <code>{generatedApiKey}</code>
                </div>
                <button
                  type="button"
                  className="ecm2-act-btn"
                  onClick={() => copyText(generatedApiKey, "API key")}
                >
                  <Copy size={13} /> Copy key
                </button>
              </div>
            )}

            <div className="ecm2-int-endpoint-box">
              <div className="ecm2-int-endpoint-head">
                <span className="ecm2-int-endpoint-label">
                  Check a customer&apos;s exemption status
                </span>
                <button
                  type="button"
                  className="ecm2-act-btn"
                  onClick={() =>
                    copyText(
                      `curl -H "x-api-key: ${generatedApiKey || "YOUR_API_KEY"}" "https://saastaxcalc.com/api/v1/exemptions/check?customer_email=billing@acme.com&state=CA"`,
                      "Example request"
                    )
                  }
                >
                  <Copy size={13} /> Copy example
                </button>
              </div>
              <code className="ecm2-int-endpoint-code">
                {`GET https://saastaxcalc.com/api/v1/exemptions/check?customer_email=billing@acme.com&state=CA`}
              </code>
            </div>

            <form onSubmit={handleSaveWebhook} className="ecm2-int-webhook-form">
              <label htmlFor="ecm-int-webhook-url" className="ecm2-int-webhook-label">
                Webhook URL (optional)
              </label>
              <div className="ecm2-int-webhook-row">
                <input
                  id="ecm-int-webhook-url"
                  type="url"
                  className="ecm2-int-webhook-input"
                  placeholder="https://erp.yourcompany.com/webhooks/saastaxcalc"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
                <button
                  type="submit"
                  className="ecm2-act-btn"
                  disabled={savingWebhook || !canManageTeam}
                >
                  {savingWebhook ? "Saving..." : "Save URL"}
                </button>
                {statusData?.apiWebhook?.webhookUrl && (
                  <button
                    type="button"
                    className="ecm2-act-btn"
                    disabled={!canManageTeam}
                    onClick={async () => {
                      try {
                        const res = await fetch("/api/ecm/integrations/api-keys/", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          credentials: "same-origin",
                          body: JSON.stringify({ orgId: ws.org.id, action: "test_webhook" }),
                        });
                        const data = (await res.json()) as { ok?: boolean; status?: number; error?: string };
                        if (res.ok && data.ok) {
                          onToast(`Test webhook delivered (HTTP ${data.status}).`);
                        } else {
                          onToast(data.error || "Webhook test failed.");
                        }
                      } catch {
                        onToast("Webhook test failed.");
                      }
                    }}
                  >
                    Test webhook
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Recent Sync Activity */}
      {syncLogs.length > 0 && (
        <section className="ecm2-int-log-card" aria-label="Recent sync activity">
          <div className="ecm2-int-log-head">
            <h3 className="ecm2-int-log-title">Recent sync activity</h3>
          </div>
          <div className="ecm2-int-log-scroll">
            <table className="ecm2-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Pulled</th>
                  <th>Pushed</th>
                  <th>Flagged</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {syncLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: "nowrap", color: "#465347" }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>{log.direction}</td>
                    <td>{log.customersPulled}</td>
                    <td>{log.customersPushed}</td>
                    <td>{log.flaggedCount}</td>
                    <td>{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

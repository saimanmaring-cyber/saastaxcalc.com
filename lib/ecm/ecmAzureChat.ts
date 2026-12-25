// Azure OpenAI chat completions — the brain behind the Support live chat assistant.
// Requires AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_DEPLOYMENT.

export interface AzureOpenAiConfig {
  endpoint: string;
  apiKey: string;
  deployment: string;
  apiVersion: string;
}

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

export function resolveAzureOpenAiConfig(): AzureOpenAiConfig | null {
  const endpoint = cleanEnv(process.env.AZURE_OPENAI_ENDPOINT).replace(/\/+$/, "");
  const apiKey = cleanEnv(process.env.AZURE_OPENAI_API_KEY);
  const deployment = cleanEnv(process.env.AZURE_OPENAI_DEPLOYMENT);
  if (!endpoint || !apiKey || !deployment) return null;
  if (!/^https:\/\/.+/.test(endpoint)) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9._~-]{1,63}$/.test(deployment)) return null;
  const apiVersion = cleanEnv(process.env.AZURE_OPENAI_API_VERSION) || "2025-04-01-preview";
  return { endpoint, apiKey, deployment, apiVersion };
}

export interface AzureChatTurn {
  role: "user" | "assistant" | "system";
  content: string;
}

// Returns the assistant reply text, or null when Azure is unconfigured or the call fails
// so callers can fall back to their existing human flow.
export async function azureChatReply(params: {
  systemPrompt: string;
  messages: AzureChatTurn[];
  maxTokens?: number;
}): Promise<string | null> {
  const cfg = resolveAzureOpenAiConfig();
  if (!cfg) return null;
  const base = /\/openai$/.test(cfg.endpoint) ? cfg.endpoint : `${cfg.endpoint}/openai`;
  const url = `${base}/deployments/${encodeURIComponent(cfg.deployment)}/chat/completions?api-version=${encodeURIComponent(cfg.apiVersion)}`;
  const isReasoningOrNextGen = /^(o[134]|gpt-[56])/i.test(cfg.deployment);
  const payload: Record<string, unknown> = {
    messages: [{ role: "system", content: params.systemPrompt }, ...params.messages.slice(-12)],
    ...(isReasoningOrNextGen
      ? { max_completion_tokens: Math.max(params.maxTokens ?? 600, 1200) }
      : { temperature: 0.4, max_tokens: params.maxTokens ?? 600 }),
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "api-key": cfg.apiKey },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    } | null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) return null;
    return content.trim().slice(0, 4000);
  } catch {
    return null;
  }
}

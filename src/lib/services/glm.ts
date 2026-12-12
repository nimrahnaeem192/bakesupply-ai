import { createHmac } from "crypto";

export const GLM_DEFAULT_BASE_URL = "https://open.bigmodel.cn/api/paas/v4";
export const GLM_DEFAULT_CHAT_MODEL = "glm-4-flash";

export interface GlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

/**
 * Reads GLM configuration from the environment.
 *
 * Supported shapes:
 * - GLM_API_KEY in the Zhipu `{accessId}.{secret}` format.
 * - GLM_API_KEY as the raw secret together with GLM_ACCESS_ID, which is
 *   combined into `{accessId}.{secret}`.
 */
function getGlmConfig(): GlmConfig | null {
  const rawKey = process.env.GLM_API_KEY?.trim();
  if (!rawKey) return null;

  const accessId = process.env.GLM_ACCESS_ID?.trim();
  const apiKey = rawKey.includes(".")
    ? rawKey
    : accessId
      ? `${accessId}.${rawKey}`
      : rawKey;

  return {
    apiKey,
    baseUrl: (process.env.GLM_BASE_URL?.trim() || GLM_DEFAULT_BASE_URL).replace(/\/$/, ""),
    model: process.env.GLM_CHAT_MODEL?.trim() || GLM_DEFAULT_CHAT_MODEL,
  };
}

export function isGlmLiveConfigured(): boolean {
  return getGlmConfig() !== null;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Zhipu/Z.AI accepts a short-lived HS256 JWT signed with the key secret for
 * `{id}.{secret}` credentials. Raw keys are passed through unchanged.
 */
function buildAuthorizationToken(apiKey: string): string {
  if (!apiKey.includes(".")) {
    return apiKey;
  }

  const [id, secret] = apiKey.split(".");
  if (!id || !secret) {
    return apiKey;
  }

  const now = Date.now();
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT", sign_type: "SIGN" }));
  const payload = base64Url(
    JSON.stringify({ api_key: id, exp: now + 3_600_000, timestamp: now })
  );
  const signingInput = `${header}.${payload}`;
  const signature = base64Url(
    createHmac("sha256", secret).update(signingInput).digest()
  );

  return `${signingInput}.${signature}`;
}

export interface GlmChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Calls an OpenAI-compatible `/chat/completions` endpoint (GLM/Zhipu/Z.AI).
 * Returns the raw assistant text, or null when unavailable/unconfigured.
 */
export async function glmChatCompletion(params: {
  messages: GlmChatMessage[];
  temperature?: number;
  responseFormatJson?: boolean;
  maxTokens?: number;
}): Promise<{ text: string } | null> {
  const config = getGlmConfig();
  if (!config) return null;

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${buildAuthorizationToken(config.apiKey)}`,
        "Content-Type": "application/json",
        "Accept-Language": "en-US,en",
      },
      body: JSON.stringify({
        model: config.model,
        messages: params.messages,
        temperature: params.temperature ?? 0.2,
        stream: false,
        ...(params.maxTokens ? { max_tokens: params.maxTokens } : {}),
        ...(params.responseFormatJson
          ? { response_format: { type: "json_object" } }
          : {}),
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(
        `GLM API error HTTP ${response.status}: ${errorText.slice(0, 300)}`
      );
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text ? { text } : null;
  } catch (err) {
    console.error("GLM request failed:", err);
    return null;
  }
}

import { GoogleGenAI } from "@google/genai";
import { glmChatCompletion, isGlmLiveConfigured } from "@/lib/services/glm";

export const GEMINI_CHAT_MODEL =
  process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-3.5-flash-lite";
export const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;

function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function isGeminiLiveConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

function getClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

/**
 * Generates a 768-dimension vector embedding using Gemini's official embedding model.
 * Returns null when GEMINI_API_KEY is not configured.
 */
export async function generateEmbedding(text: string): Promise<{
  embedding: number[] | null;
  model: string | null;
  isMock: boolean;
}> {
  const client = getClient();
  if (!client) {
    return { embedding: null, model: null, isMock: true };
  }

  try {
    const res = await client.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: text.slice(0, 8000),
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    const values = res.embeddings?.[0]?.values ?? null;
    if (!values || values.length === 0) {
      return { embedding: null, model: null, isMock: true };
    }
    return {
      embedding: values,
      model: GEMINI_EMBEDDING_MODEL,
      isMock: false,
    };
  } catch (err) {
    console.error("Gemini embedContent error:", err);
    return { embedding: null, model: null, isMock: true };
  }
}

export interface GeminiStructuredIntent {
  intent:
    | "INGREDIENT_SEARCH"
    | "RECIPE_TO_ORDER"
    | "CATALOGUE_QA"
    | "PRODUCT_COMPARISON"
    | "GENERAL_FAQ"
    | "BULK_ENQUIRY";
  ingredientQuery?: string;
  intendedUse?: string;
  requestedYield?: number;
  originalYield?: number;
  recipeIngredients?: Array<{
    name: string;
    quantity: number;
    unit: string;
  }>;
  requestedItems?: Array<{
    product: string;
    quantity: number;
    unit: string;
  }>;
  comparisonCategoryOrKeyword?: string;
}

/**
 * Extracts structured purchasing intent from natural language using the
 * configured live LLM provider (GLM first, then Gemini), and falls back to
 * deterministic rule-based parsing when no live provider is available.
 */
export async function analyzePurchasingIntent(params: {
  message: string;
  supplierName: string;
  supplierInstructions?: string | null;
}): Promise<{
  parsed: GeminiStructuredIntent;
  isMock: boolean;
}> {
  const prompt = [
    `You are an intent and entity parser for bakery supplier "${params.supplierName}".`,
    `Never invent products, prices, stock, or recipe quantities.`,
    `Classify the customer message into JSON with fields:`,
    `intent: "INGREDIENT_SEARCH" | "RECIPE_TO_ORDER" | "CATALOGUE_QA" | "PRODUCT_COMPARISON" | "GENERAL_FAQ" | "BULK_ENQUIRY"`,
    `requestedItems: array of { product, quantity, unit } for bulk purchasing lists such as "10 kg chocolate, 5 boxes of cream"`,
    `ingredientQuery: string (if searching or asking about an ingredient/product)`,
    `intendedUse: string (e.g. "cake coating", "lamination", "piping")`,
    `requestedYield: number (if customer asks for N cupcakes/cakes/loaves etc.)`,
    `originalYield: number (ONLY if explicitly stated in customer message)`,
    `recipeIngredients: array of { name: string, quantity: number, unit: string } (ONLY if explicitly provided in message)`,
    `comparisonCategoryOrKeyword: string (if comparing products)`,
    `Return ONLY valid JSON.`,
    `Message: ${params.message}`,
  ].join("\n");

  if (isGlmLiveConfigured()) {
    try {
      const glm = await glmChatCompletion({
        messages: [
          {
            role: "system",
            content: "You are a strict JSON-only intent parser. Return only valid JSON.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.1,
        responseFormatJson: true,
      });
      if (glm) {
        const parsed = JSON.parse(glm.text) as GeminiStructuredIntent;
        if (parsed && parsed.intent) {
          return { parsed, isMock: false };
        }
      }
    } catch (err) {
      console.error("GLM intent parsing fallback triggered:", err);
    }
  }

  const client = getClient();
  if (client) {
    try {
      const response = await client.models.generateContent({
        model: GEMINI_CHAT_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });

      const text = response.text?.trim();
      if (text) {
        const parsed = JSON.parse(text) as GeminiStructuredIntent;
        if (parsed && parsed.intent) {
          return { parsed, isMock: false };
        }
      }
    } catch (err) {
      console.error("Gemini intent parsing fallback triggered:", err);
    }
  }

  return {
    parsed: deterministicIntentParse(params.message),
    isMock: true,
  };
}

/**
 * Generates grounded conversational prose using ONLY verified supplier records supplied in context.
 * Tries the configured live LLM provider (GLM first, then Gemini) and falls back to the
 * deterministic response when none is available.
 */
export async function generateGroundedChatResponse(params: {
  supplierName: string;
  supplierInstructions?: string | null;
  customerMessage: string;
  groundedFacts: string;
  fallbackText: string;
}): Promise<{ text: string; isMock: boolean }> {
  const systemAndContext = [
    `You are the dedicated AI purchasing assistant for "${params.supplierName}".`,
    `STRICT ACCURACY RULES:`,
    `1. Use ONLY the verified supplier facts provided below. Never mention any other supplier.`,
    `2. Never invent products, prices, stock quantities, or recipe quantities.`,
    `3. Never claim unverified stock is available; clearly state verified vs unverified vs stale vs out of stock.`,
    `4. Never silently substitute an alternative product; separate exact matches and alternatives.`,
    `5. Follow supplier instructions: ${params.supplierInstructions || "Standard B2B bakery procurement rules."}`,
    `\nVERIFIED SUPPLIER CONTEXT:\n${params.groundedFacts}`,
    `\nCUSTOMER REQUEST:\n${params.customerMessage}`,
  ].join("\n");

  if (isGlmLiveConfigured()) {
    try {
      const glm = await glmChatCompletion({
        messages: [
          {
            role: "system",
            content:
              "You are a precise B2B bakery purchasing assistant. Only use supplied verified facts.",
          },
          { role: "user", content: systemAndContext },
        ],
        temperature: 0.2,
      });
      if (glm) {
        return { text: glm.text, isMock: false };
      }
    } catch (err) {
      console.error("GLM generateContent fallback triggered:", err);
    }
  }

  const client = getClient();
  if (client) {
    try {
      const response = await client.models.generateContent({
        model: GEMINI_CHAT_MODEL,
        contents: systemAndContext,
        config: { temperature: 0.2 },
      });

      const output = response.text?.trim();
      if (output) {
        return { text: output, isMock: false };
      }
    } catch (err) {
      console.error("Gemini generateContent fallback triggered:", err);
    }
  }

  return { text: params.fallbackText, isMock: true };
}

/**
 * True when any live conversational LLM provider (GLM or Gemini) is configured.
 */
export function isLlmLiveConfigured(): boolean {
  return isGlmLiveConfigured() || isGeminiLiveConfigured();
}

/**
 * Deterministic local parser used when GEMINI_API_KEY is absent or unavailable.
 */
export function deterministicIntentParse(message: string): GeminiStructuredIntent {
  const lower = message.toLowerCase();

  // Check recipe-to-order patterns
  const yieldMatch = lower.match(/(?:for|make|bake)\s+(\d+)\s+(?:chocolate\s+|vanilla\s+)?(?:cupcakes|cakes|cookies|croissants|loaves|muffins|pastries)/i);
  const originalYieldMatch = lower.match(/(?:original\s+yield|makes|yields|serves|recipe\s+for)\s*:?\s*(\d+)/i);

  // Extract explicit ingredient lines like "200 g chocolate", "1.5 kg flour", "500 ml cream"
  const recipeIngredients: Array<{ name: string; quantity: number; unit: string }> = [];
  const ingRegex = /(\d+(?:\.\d+)?)\s*(kg|g|l|litre|litres|ml|pcs|pieces|piece|box|boxes|carton|cartons|pack|packs)\s+(?:of\s+)?([a-z][a-z0-9\s-]{1,40}?)(?=,|\n|;|\band\b|$)/gi;
  let match: RegExpExecArray | null;
  while ((match = ingRegex.exec(message)) !== null) {
    const qty = Number(match[1]);
    const unit = match[2] ?? "";
    const name = (match[3] ?? "").trim();
    if (qty > 0 && unit && name) {
      recipeIngredients.push({ name, quantity: qty, unit });
    }
  }

  if (yieldMatch || lower.includes("recipe") || originalYieldMatch) {
    return {
      intent: "RECIPE_TO_ORDER",
      requestedYield: yieldMatch?.[1] ? Number(yieldMatch[1]) : undefined,
      originalYield: originalYieldMatch?.[1] ? Number(originalYieldMatch[1]) : undefined,
      recipeIngredients: recipeIngredients.length > 0 ? recipeIngredients : undefined,
    };
  }

  if (recipeIngredients.length >= 1) {
    return {
      intent: "BULK_ENQUIRY",
      requestedItems: recipeIngredients.map((ing) => ({
        product: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
      })),
      ingredientQuery: recipeIngredients.map((ing) => ing.name).join(", "),
    };
  }

  if (lower.includes("compare") || lower.includes("comparison") || lower.includes("difference between")) {
    const cleaned = lower
      .replace(/compare|comparison|difference between|products|your|our|which|do you sell/g, " ")
      .trim();
    return {
      intent: "PRODUCT_COMPARISON",
      comparisonCategoryOrKeyword: cleaned || "cream",
      ingredientQuery: cleaned || "cream",
    };
  }

  if (
    lower.includes("which") ||
    lower.includes("what") ||
    lower.includes("do you sell") ||
    lower.includes("list") ||
    lower.includes("catalogue") ||
    lower.includes("catalog")
  ) {
    const cleaned = lower
      .replace(/which|what|products|do you sell|do you have|list|catalogue|catalog|in stock|\?/g, " ")
      .trim();
    return {
      intent: "CATALOGUE_QA",
      ingredientQuery: cleaned || undefined,
    };
  }

  const useMatch = message.match(/\bfor\s+([a-z\s]{3,40})(?:$|\.|,|\?)/i);
  const cleanedSearch = lower
    .replace(/i need|looking for|search|find|buy|order|for\s+[a-z\s]+$/gi, " ")
    .trim();

  return {
    intent: "INGREDIENT_SEARCH",
    ingredientQuery: cleanedSearch || message.trim(),
    intendedUse: useMatch?.[1]?.trim(),
  };
}

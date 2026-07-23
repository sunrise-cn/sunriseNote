/**
 * Frontend-only lookup table of approximate LLM context-window sizes.
 *
 * The backend exposes no per-model `context_window` metadata, so the context
 * meter in the sources column resolves its denominator from this table by the
 * current chat model's name. Every consumer must present the result as an
 * approximation (「约」/「~」) — both the numerator (tiktoken estimate) and the
 * denominator (this table) are estimates, not exact accounting.
 */

/** Fallback window used when the model is unknown or not in the table. */
export const DEFAULT_CONTEXT_WINDOW = 32_000

interface ContextWindowRule {
  /** Matched against the normalized (trimmed, lowercased) model name. */
  pattern: RegExp
  tokens: number
}

/**
 * Ordered most-specific first; the first matching rule wins.
 * Values are the commonly documented context windows per model family.
 */
const CONTEXT_WINDOW_RULES: ContextWindowRule[] = [
  // OpenAI
  { pattern: /^gpt-3\.5/, tokens: 16_385 },
  { pattern: /^gpt-4-turbo/, tokens: 128_000 },
  { pattern: /^gpt-4o/, tokens: 128_000 },
  { pattern: /^gpt-4\.1/, tokens: 1_000_000 },
  { pattern: /^gpt-4\b/, tokens: 8_192 },
  { pattern: /^gpt-5/, tokens: 256_000 },
  { pattern: /^o[134]/, tokens: 200_000 },
  // Anthropic Claude
  { pattern: /^claude-/, tokens: 200_000 },
  // Google Gemini (1.5 / 2.x families all ship 1M)
  { pattern: /^gemini-/, tokens: 1_000_000 },
  // DeepSeek
  { pattern: /^deepseek-/, tokens: 64_000 },
  // xAI Grok
  { pattern: /^grok-/, tokens: 131_072 },
  // Mistral / Mixtral
  { pattern: /^(mistral-large|mistral-medium|mixtral|codestral|magistral)/, tokens: 128_000 },
  { pattern: /^mistral/, tokens: 32_000 },
  // Meta Llama (3.1+ ships 128k; earlier generations 8k)
  { pattern: /^llama-?3\.[13]/, tokens: 128_000 },
  { pattern: /^llama/, tokens: 8_192 },
  // Alibaba Qwen (2.x/3.x instruct models are 128k-class)
  { pattern: /^qwen/, tokens: 128_000 },
  // Moonshot / Kimi
  { pattern: /^(moonshot|kimi)/, tokens: 128_000 },
]

/**
 * Some model names embed their window directly, e.g. `moonshot-v1-128k`.
 * Returns the parsed value, or null when no such suffix is present.
 */
function windowFromNameSuffix(name: string): number | null {
  const match = name.match(/-(\d{2,4})k(?:-|$)/)
  if (!match) return null
  const thousands = Number.parseInt(match[1], 10)
  return Number.isFinite(thousands) && thousands > 0 ? thousands * 1_000 : null
}

/**
 * Resolve the approximate context-window size (in tokens) for a model name.
 * Unknown or empty names fall back to {@link DEFAULT_CONTEXT_WINDOW}.
 */
export function getContextWindow(modelName?: string | null): number {
  const name = modelName?.trim().toLowerCase()
  if (!name) return DEFAULT_CONTEXT_WINDOW

  const fromSuffix = windowFromNameSuffix(name)
  if (fromSuffix !== null) return fromSuffix

  for (const rule of CONTEXT_WINDOW_RULES) {
    if (rule.pattern.test(name)) return rule.tokens
  }
  return DEFAULT_CONTEXT_WINDOW
}

/** Locale-aware thousands separator for token counts (12,400 / 12.400 / …). */
export function formatTokenCount(value: number, locale?: string): string {
  return new Intl.NumberFormat(locale || undefined).format(value)
}

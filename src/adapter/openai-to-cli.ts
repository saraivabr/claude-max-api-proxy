/**
 * Converts OpenAI chat request format to Claude CLI input
 */

const MODEL_MAP: Record<string, string> = {
  // Specific versions (preferred)
  "claude-sonnet-4-6": "claude-sonnet-4-6",
  "claude-haiku-4-5": "claude-haiku-4-5",
  "claude-opus-4-5": "claude-opus-4-5",
  // Generic names → specific versions
  "claude-sonnet-4": "claude-sonnet-4-6",
  "claude-haiku-4": "claude-haiku-4-5",
  "claude-opus-4": "claude-opus-4-5",
  // Provider-prefixed (claude-code-cli/...)
  "claude-code-cli/claude-sonnet-4-6": "claude-sonnet-4-6",
  "claude-code-cli/claude-haiku-4-5": "claude-haiku-4-5",
  "claude-code-cli/claude-sonnet-4": "claude-sonnet-4-6",
  "claude-code-cli/claude-haiku-4": "claude-haiku-4-5",
  "claude-code-cli/claude-opus-4": "claude-opus-4-5",
  // OpenClaw claude-max prefix
  "claude-max/claude-sonnet-4-6": "claude-sonnet-4-6",
  "claude-max/claude-haiku-4-5": "claude-haiku-4-5",
  "claude-max/claude-opus-4-5": "claude-opus-4-5",
  // Short aliases
  sonnet: "claude-sonnet-4-6",
  haiku: "claude-haiku-4-5",
  opus: "claude-opus-4-5",
};

export interface OpenAIContentPart {
  type: "text" | "image_url";
  text?: string;
}

export interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string | OpenAIContentPart[];
}

export interface OpenAIChatRequest {
  model: string;
  messages: OpenAIMessage[];
  stream?: boolean;
  user?: string;
}

export interface CliInput {
  prompt: string;
  model: string;
  sessionId?: string;
}

/** Resolve OpenAI model string → Claude CLI model name */
export function extractModel(model: string): string {
  if (MODEL_MAP[model]) return MODEL_MAP[model];
  const stripped = model.replace(/^(claude-code-cli|claude-max)\//, "");
  if (MODEL_MAP[stripped]) return MODEL_MAP[stripped];
  return "claude-sonnet-4-6";
}

/**
 * Extract plain text from OpenAI content field.
 * Handles both string and array formats:
 *   - string: "hello"
 *   - array:  [{type:"text", text:"hello"}, ...]
 */
function extractTextContent(c: string | OpenAIContentPart[]): string {
  if (Array.isArray(c)) {
    return c
      .filter((p): p is OpenAIContentPart & { type: "text" } => p?.type === "text")
      .map((p) => p.text ?? "")
      .join("\n");
  }
  return c ?? "";
}

/** Convert OpenAI messages array to a single prompt string for Claude CLI */
export function messagesToPrompt(messages: OpenAIMessage[]): string {
  const parts: string[] = [];
  for (const msg of messages) {
    const text = extractTextContent(msg.content);
    switch (msg.role) {
      case "system":
        parts.push(`<system>\n${text}\n</system>\n`);
        break;
      case "user":
        parts.push(text);
        break;
      case "assistant":
        parts.push(`<previous_response>\n${text}\n</previous_response>\n`);
        break;
    }
  }
  return parts.join("\n").trim();
}

/** Convert full OpenAI chat request to CLI input format */
export function openaiToCli(request: OpenAIChatRequest): CliInput {
  return {
    prompt: messagesToPrompt(request.messages),
    model: extractModel(request.model),
    sessionId: request.user,
  };
}

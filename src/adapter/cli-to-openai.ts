/**
 * Converts Claude CLI output to OpenAI-compatible response format
 */
import type { AssistantMessage, ResultMessage } from "../types/claude-cli.js";

export interface OpenAIChunk {
  id: string;
  object: "chat.completion.chunk";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: { role?: "assistant"; content?: string };
    finish_reason: "stop" | null;
  }>;
}

export interface OpenAICompletion {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: "assistant"; content: string };
    finish_reason: "stop";
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/** Normalize verbose Claude model names to a short form */
function normalizeModelName(model: string): string {
  if (model.includes("opus")) return "claude-opus-4";
  if (model.includes("sonnet")) return "claude-sonnet-4";
  if (model.includes("haiku")) return "claude-haiku-4";
  return model;
}

/** Extract plain text from a Claude CLI assistant message */
export function extractTextContent(message: AssistantMessage): string {
  return message.message.content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("");
}

/** Convert a Claude CLI assistant message to an OpenAI streaming chunk */
export function cliToOpenaiChunk(
  message: AssistantMessage,
  requestId: string,
  isFirst = false
): OpenAIChunk {
  const text = extractTextContent(message);
  return {
    id: `chatcmpl-${requestId}`,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model: normalizeModelName(message.message.model),
    choices: [
      {
        index: 0,
        delta: {
          role: isFirst ? "assistant" : undefined,
          content: text,
        },
        finish_reason: message.message.stop_reason ? "stop" : null,
      },
    ],
  };
}

/** Create the final `[DONE]` chunk for SSE streaming */
export function createDoneChunk(requestId: string, model: string): OpenAIChunk {
  return {
    id: `chatcmpl-${requestId}`,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model: normalizeModelName(model),
    choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
  };
}

/** Convert a Claude CLI result to a full OpenAI non-streaming completion */
export function cliResultToOpenai(
  result: ResultMessage,
  requestId: string
): OpenAICompletion {
  const modelName = result.usage ? "claude-sonnet-4" : "claude-sonnet-4";
  return {
    id: `chatcmpl-${requestId}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: normalizeModelName(modelName),
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: result.result },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: result.usage?.input_tokens ?? 0,
      completion_tokens: result.usage?.output_tokens ?? 0,
      total_tokens:
        (result.usage?.input_tokens ?? 0) + (result.usage?.output_tokens ?? 0),
    },
  };
}

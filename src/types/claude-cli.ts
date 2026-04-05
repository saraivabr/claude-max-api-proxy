/**
 * Types for Claude Code CLI JSON streaming output
 */

export interface ClaudeContentBlock {
  type: "text" | "tool_use" | "tool_result";
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
}

export interface ClaudeMessage {
  id: string;
  type: "message";
  role: "assistant";
  content: ClaudeContentBlock[];
  model: string;
  stop_reason: string | null;
  stop_sequence: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

export interface AssistantMessage {
  type: "assistant";
  message: ClaudeMessage;
}

export interface ResultMessage {
  type: "result";
  subtype: "success" | "error";
  is_error: boolean;
  result: string;
  session_id: string;
  cost_usd?: number;
  duration_ms?: number;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens: number;
    cache_creation_input_tokens: number;
  };
}

export interface ContentDelta {
  type: "content_block_delta";
  index: number;
  delta: {
    type: "text_delta";
    text: string;
  };
}

export interface StreamEvent {
  type: "stream_event";
  event: ContentDelta | { type: string };
}

export interface SystemInit {
  type: "system";
  subtype: "init";
  session_id: string;
  tools: string[];
  model: string;
}

export type ClaudeCliMessage =
  | AssistantMessage
  | ResultMessage
  | StreamEvent
  | SystemInit;

export function isAssistantMessage(msg: ClaudeCliMessage): msg is AssistantMessage {
  return msg.type === "assistant";
}

export function isResultMessage(msg: ClaudeCliMessage): msg is ResultMessage {
  return msg.type === "result";
}

export function isStreamEvent(msg: ClaudeCliMessage): msg is StreamEvent {
  return msg.type === "stream_event";
}

export function isContentDelta(
  msg: ClaudeCliMessage
): msg is StreamEvent & { event: ContentDelta } {
  return isStreamEvent(msg) && (msg as StreamEvent).event.type === "content_block_delta";
}

export function isSystemInit(msg: ClaudeCliMessage): msg is SystemInit {
  return msg.type === "system" && (msg as SystemInit).subtype === "init";
}

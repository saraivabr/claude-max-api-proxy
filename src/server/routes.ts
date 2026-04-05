/**
 * API Route Handlers — OpenAI-compatible endpoints
 */
import type { Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { ClaudeSubprocess } from "../subprocess/manager.js";
import { openaiToCli, type OpenAIChatRequest } from "../adapter/openai-to-cli.js";
import { cliResultToOpenai, createDoneChunk } from "../adapter/cli-to-openai.js";

/** POST /v1/chat/completions */
export async function handleChatCompletions(req: Request, res: Response): Promise<void> {
  const requestId = uuidv4().replace(/-/g, "").slice(0, 24);
  const body = req.body as OpenAIChatRequest;
  const stream = body.stream === true;

  try {
    if (!body.messages?.length) {
      res.status(400).json({
        error: {
          message: "messages is required and must be a non-empty array",
          type: "invalid_request_error",
          code: "invalid_messages",
        },
      });
      return;
    }

    const cliInput = openaiToCli(body);
    const subprocess = new ClaudeSubprocess();

    if (stream) {
      await handleStreamingResponse(res, subprocess, cliInput, requestId);
    } else {
      await handleNonStreamingResponse(res, subprocess, cliInput, requestId);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[handleChatCompletions] Error:", message);
    if (!res.headersSent) {
      res.status(500).json({ error: { message, type: "server_error", code: null } });
    }
  }
}

/**
 * Stream response via SSE (Server-Sent Events).
 *
 * NOTE: req.on("close") fires when the request body is fully received, NOT on
 * client disconnect. Use res.on("close") to detect actual disconnection.
 */
async function handleStreamingResponse(
  res: Response,
  subprocess: ClaudeSubprocess,
  cliInput: ReturnType<typeof openaiToCli>,
  requestId: string
): Promise<void> {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Request-Id", requestId);
  res.flushHeaders();
  res.write(":ok\n\n");

  return new Promise((resolve) => {
    let isFirst = true;
    let lastModel = "claude-sonnet-4";
    let isComplete = false;

    res.on("close", () => {
      if (!isComplete) subprocess.kill();
      resolve();
    });

    subprocess.on("content_delta", (event) => {
      const text = (event.event.delta as { text?: string })?.text ?? "";
      if (text && !res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            id: `chatcmpl-${requestId}`,
            object: "chat.completion.chunk",
            created: Math.floor(Date.now() / 1000),
            model: lastModel,
            choices: [
              {
                index: 0,
                delta: { role: isFirst ? "assistant" : undefined, content: text },
                finish_reason: null,
              },
            ],
          })}\n\n`
        );
        isFirst = false;
      }
    });

    subprocess.on("assistant", (message) => {
      lastModel = message.message.model;
    });

    subprocess.on("result", () => {
      isComplete = true;
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(createDoneChunk(requestId, lastModel))}\n\n`);
        res.write("data: [DONE]\n\n");
        res.end();
      }
      resolve();
    });

    subprocess.on("error", (error: Error) => {
      console.error("[Streaming] Error:", error.message);
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ error: { message: error.message, type: "server_error", code: null } })}\n\n`
        );
        res.end();
      }
      resolve();
    });

    subprocess.on("close", (code: number) => {
      if (!res.writableEnded) {
        if (code !== 0 && !isComplete) {
          res.write(
            `data: ${JSON.stringify({ error: { message: `Process exited with code ${code}`, type: "server_error", code: null } })}\n\n`
          );
        }
        res.write("data: [DONE]\n\n");
        res.end();
      }
      resolve();
    });

    subprocess
      .start(cliInput.prompt, { model: cliInput.model, sessionId: cliInput.sessionId })
      .catch((err: Error) => {
        console.error("[Streaming] Subprocess start error:", err);
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({ error: { message: err.message, type: "server_error", code: null } })}\n\n`
          );
          res.end();
        }
        resolve();
      });
  });
}

async function handleNonStreamingResponse(
  res: Response,
  subprocess: ClaudeSubprocess,
  cliInput: ReturnType<typeof openaiToCli>,
  requestId: string
): Promise<void> {
  return new Promise((resolve) => {
    let finalResult: Parameters<typeof cliResultToOpenai>[0] | null = null;

    subprocess.on("result", (result) => { finalResult = result; });

    subprocess.on("error", (error: Error) => {
      console.error("[NonStreaming] Error:", error.message);
      res.status(500).json({ error: { message: error.message, type: "server_error", code: null } });
      resolve();
    });

    subprocess.on("close", (code: number) => {
      if (finalResult) {
        res.json(cliResultToOpenai(finalResult, requestId));
      } else if (!res.headersSent) {
        res.status(500).json({
          error: {
            message: `Claude CLI exited with code ${code} without response`,
            type: "server_error",
            code: null,
          },
        });
      }
      resolve();
    });

    subprocess
      .start(cliInput.prompt, { model: cliInput.model, sessionId: cliInput.sessionId })
      .catch((err: Error) => {
        res.status(500).json({ error: { message: err.message, type: "server_error", code: null } });
        resolve();
      });
  });
}

/** GET /v1/models */
export function handleModels(_req: Request, res: Response): void {
  const created = Math.floor(Date.now() / 1000);
  res.json({
    object: "list",
    data: [
      { id: "claude-opus-4",   object: "model", owned_by: "anthropic", created },
      { id: "claude-sonnet-4", object: "model", owned_by: "anthropic", created },
      { id: "claude-haiku-4",  object: "model", owned_by: "anthropic", created },
    ],
  });
}

/** GET /health */
export function handleHealth(_req: Request, res: Response): void {
  res.json({ status: "ok", provider: "claude-max-proxy", timestamp: new Date().toISOString() });
}

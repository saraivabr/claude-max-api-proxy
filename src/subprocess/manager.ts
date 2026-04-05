/**
 * Claude Code CLI Subprocess Manager
 *
 * Spawns and manages Claude CLI subprocesses using spawn() instead of exec()
 * to prevent shell injection vulnerabilities.
 *
 * Key patches vs. original:
 *  - cwd: "/home/node"   → fixes spawn -13 / EACCES on Docker/Linux
 *  - --dangerously-skip-permissions → silences interactive tool-approval prompts
 */
import { spawn, ChildProcess } from "child_process";
import { EventEmitter } from "events";
import {
  isAssistantMessage,
  isResultMessage,
  isContentDelta,
  ClaudeCliMessage,
} from "../types/claude-cli.js";

const DEFAULT_TIMEOUT = 300_000; // 5 minutes

export interface SubprocessOptions {
  model: string;
  sessionId?: string;
  timeout?: number;
}

export interface VerifyResult {
  ok: boolean;
  version?: string;
  error?: string;
}

export class ClaudeSubprocess extends EventEmitter {
  private process: ChildProcess | null = null;
  private buffer = "";
  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private isKilled = false;

  /** Start the Claude CLI subprocess with the given prompt */
  async start(prompt: string, options: SubprocessOptions): Promise<void> {
    const args = this.buildArgs(prompt, options);
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;

    return new Promise((resolve, reject) => {
      try {
        this.process = spawn("claude", args, {
          cwd: "/home/node", // Must be writable; fixes EACCES (-13) on Docker
          env: { ...process.env },
          stdio: ["pipe", "pipe", "pipe"],
        });

        this.timeoutId = setTimeout(() => {
          if (!this.isKilled) {
            this.isKilled = true;
            this.process?.kill("SIGTERM");
            this.emit("error", new Error(`Request timed out after ${timeout}ms`));
          }
        }, timeout);

        this.process.on("error", (err) => {
          this.clearTimeout();
          if (err.message.includes("ENOENT")) {
            reject(
              new Error(
                "Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code"
              )
            );
          } else {
            reject(err);
          }
        });

        this.process.stdin?.end();
        console.error(`[Subprocess] PID: ${this.process.pid}`);

        this.process.stdout?.on("data", (chunk: Buffer) => {
          this.buffer += chunk.toString();
          this.processBuffer();
        });

        this.process.stderr?.on("data", (chunk: Buffer) => {
          const text = chunk.toString().trim();
          if (text) console.error("[Subprocess stderr]:", text.slice(0, 200));
        });

        this.process.on("close", (code) => {
          console.error(`[Subprocess] Closed with code: ${code}`);
          this.clearTimeout();
          if (this.buffer.trim()) this.processBuffer();
          this.emit("close", code);
        });

        resolve();
      } catch (err) {
        this.clearTimeout();
        reject(err);
      }
    });
  }

  private buildArgs(prompt: string, options: SubprocessOptions): string[] {
    const args = [
      "--print",                         // Non-interactive mode
      "--output-format", "stream-json",  // Newline-delimited JSON stream
      "--verbose",                       // Required for stream-json
      "--include-partial-messages",      // Enables streaming deltas
      "--model", options.model,
      "--no-session-persistence",        // Don't write session files
      "--dangerously-skip-permissions",  // No interactive approval prompts
      prompt,
    ];
    if (options.sessionId) args.push("--session-id", options.sessionId);
    return args;
  }

  private processBuffer(): void {
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const message = JSON.parse(trimmed) as ClaudeCliMessage;
        this.emit("message", message);
        if (isContentDelta(message)) this.emit("content_delta", message);
        else if (isAssistantMessage(message)) this.emit("assistant", message);
        else if (isResultMessage(message)) this.emit("result", message);
      } catch {
        this.emit("raw", trimmed);
      }
    }
  }

  private clearTimeout(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  kill(signal: NodeJS.Signals = "SIGTERM"): void {
    if (!this.isKilled && this.process) {
      this.isKilled = true;
      this.clearTimeout();
      this.process.kill(signal);
    }
  }

  isRunning(): boolean {
    return this.process !== null && !this.isKilled && this.process.exitCode === null;
  }
}

/** Verify Claude CLI is installed and accessible */
export async function verifyClaude(): Promise<VerifyResult> {
  return new Promise((resolve) => {
    const proc = spawn("claude", ["--version"], { stdio: "pipe" });
    let output = "";
    proc.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString(); });
    proc.on("error", () =>
      resolve({
        ok: false,
        error:
          "Claude CLI not found. Install with: npm install -g @anthropic-ai/claude-code",
      })
    );
    proc.on("close", (code) => {
      if (code === 0) resolve({ ok: true, version: output.trim() });
      else resolve({ ok: false, error: "Claude CLI returned non-zero exit code" });
    });
  });
}

/**
 * Check Claude CLI authentication.
 * Credentials are stored in the OS keychain; auth errors surface on actual calls.
 */
export async function verifyAuth(): Promise<VerifyResult> {
  return { ok: true };
}

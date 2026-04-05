/**
 * Session Manager
 *
 * Maps conversation IDs to Claude CLI session IDs for maintaining
 * conversation context across requests.
 */
import { v4 as uuidv4 } from "uuid";
import fs from "fs/promises";
import path from "path";

const SESSION_FILE = path.join(
  process.env.HOME ?? "/tmp",
  ".claude-max-proxy-sessions.json"
);

/** 24 hours */
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface SessionMapping {
  clawdbotId: string;
  claudeSessionId: string;
  createdAt: number;
  lastUsedAt: number;
  model: string;
}

class SessionManager {
  private sessions = new Map<string, SessionMapping>();
  private loaded = false;

  async load(): Promise<void> {
    if (this.loaded) return;
    try {
      const data = await fs.readFile(SESSION_FILE, "utf-8");
      const parsed: Record<string, SessionMapping> = JSON.parse(data);
      this.sessions = new Map(Object.entries(parsed));
      this.loaded = true;
      console.log(`[SessionManager] Loaded ${this.sessions.size} sessions`);
    } catch {
      this.sessions = new Map();
      this.loaded = true;
    }
  }

  private async save(): Promise<void> {
    const data = Object.fromEntries(this.sessions);
    await fs.writeFile(SESSION_FILE, JSON.stringify(data, null, 2));
  }

  /** Get or create a Claude session ID for a given conversation ID */
  getOrCreate(conversationId: string, model = "sonnet"): string {
    const existing = this.sessions.get(conversationId);
    if (existing) {
      existing.lastUsedAt = Date.now();
      existing.model = model;
      return existing.claudeSessionId;
    }
    const claudeSessionId = uuidv4();
    this.sessions.set(conversationId, {
      clawdbotId: conversationId,
      claudeSessionId,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      model,
    });
    console.log(`[SessionManager] Created: ${conversationId} → ${claudeSessionId}`);
    this.save().catch((err) => console.error("[SessionManager] Save error:", err));
    return claudeSessionId;
  }

  get(conversationId: string): SessionMapping | undefined {
    return this.sessions.get(conversationId);
  }

  delete(conversationId: string): boolean {
    const deleted = this.sessions.delete(conversationId);
    if (deleted) this.save().catch((err) => console.error("[SessionManager] Save error:", err));
    return deleted;
  }

  /** Remove sessions older than SESSION_TTL_MS */
  cleanup(): number {
    const cutoff = Date.now() - SESSION_TTL_MS;
    let removed = 0;
    for (const [key, session] of this.sessions) {
      if (session.lastUsedAt < cutoff) {
        this.sessions.delete(key);
        removed++;
      }
    }
    if (removed > 0) {
      console.log(`[SessionManager] Cleaned up ${removed} expired sessions`);
      this.save().catch((err) => console.error("[SessionManager] Save error:", err));
    }
    return removed;
  }

  getAll(): SessionMapping[] {
    return Array.from(this.sessions.values());
  }

  get size(): number {
    return this.sessions.size;
  }
}

export const sessionManager = new SessionManager();

sessionManager.load().catch((err) =>
  console.error("[SessionManager] Load error:", err)
);

setInterval(() => sessionManager.cleanup(), 60 * 60 * 1000);

/**
 * Express HTTP Server — OpenAI-compatible API
 */
import express, { Express, ErrorRequestHandler } from "express";
import { createServer, Server } from "http";
import { handleChatCompletions, handleModels, handleHealth } from "./routes.js";

let serverInstance: Server | null = null;

export interface ServerConfig {
  port: number;
  host?: string;
}

function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: "10mb" }));

  if (process.env.DEBUG) {
    app.use((req, _res, next) => {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
      next();
    });
  }

  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    next();
  });

  app.options("*", (_req, res) => res.sendStatus(200));

  app.get("/health", handleHealth);
  app.get("/v1/models", handleModels);
  app.post("/v1/chat/completions", handleChatCompletions);

  app.use((_req, res) => {
    res.status(404).json({ error: { message: "Not found", type: "invalid_request_error", code: "not_found" } });
  });

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error("[Server Error]:", (err as Error).message);
    res.status(500).json({ error: { message: (err as Error).message, type: "server_error", code: null } });
  };
  app.use(errorHandler);

  return app;
}

export async function startServer(config: ServerConfig): Promise<Server> {
  const { port, host = "127.0.0.1" } = config;

  if (serverInstance) {
    console.log("[Server] Already running, returning existing instance");
    return serverInstance;
  }

  return new Promise((resolve, reject) => {
    serverInstance = createServer(createApp());

    serverInstance.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") reject(new Error(`Port ${port} is already in use`));
      else reject(err);
    });

    serverInstance.listen(port, host, () => {
      console.log(`[Server] Running at http://${host}:${port}`);
      console.log(`[Server] Endpoint: http://${host}:${port}/v1/chat/completions`);
      resolve(serverInstance!);
    });
  });
}

export async function stopServer(): Promise<void> {
  if (!serverInstance) return;
  return new Promise((resolve, reject) => {
    serverInstance!.close((err) => {
      if (err) reject(err);
      else {
        console.log("[Server] Stopped");
        serverInstance = null;
        resolve();
      }
    });
  });
}

export function getServer(): Server | null {
  return serverInstance;
}

#!/usr/bin/env node
/**
 * Standalone entry point — start the proxy server from the CLI.
 *
 * Usage:
 *   node dist/server/standalone.js [port]
 *   claude-max-api [port]               # if installed globally
 *   PORT=4000 node dist/server/standalone.js
 */
import { startServer, stopServer } from "./index.js";
import { verifyClaude, verifyAuth } from "../subprocess/manager.js";

const DEFAULT_PORT = 3456;

async function main(): Promise<void> {
  console.log("claude-max-api-proxy");
  console.log("====================\n");

  const rawPort = process.argv[2] ?? process.env.PORT ?? String(DEFAULT_PORT);
  const port = parseInt(rawPort, 10);

  if (isNaN(port) || port < 1 || port > 65535) {
    console.error(`Invalid port: ${rawPort}`);
    process.exit(1);
  }

  console.log("Checking Claude CLI...");
  const cliCheck = await verifyClaude();
  if (!cliCheck.ok) {
    console.error(`✗ ${cliCheck.error}`);
    process.exit(1);
  }
  console.log(`✓ Claude CLI: ${cliCheck.version ?? "OK"}`);

  console.log("Checking authentication...");
  const authCheck = await verifyAuth();
  if (!authCheck.ok) {
    console.error(`✗ ${authCheck.error}`);
    console.error("  Run: claude auth login");
    process.exit(1);
  }
  console.log("✓ Authenticated\n");

  await startServer({ port });

  console.log("\nReady. Test with:");
  console.log(
    `  curl http://localhost:${port}/health`
  );
  console.log(
    `  curl -sX POST http://localhost:${port}/v1/chat/completions \\`
  );
  console.log(`    -H "Content-Type: application/json" \\`);
  console.log(
    `    -d '{"model":"claude-sonnet-4","messages":[{"role":"user","content":"Hello!"}]}'`
  );
  console.log("\nPress Ctrl+C to stop.\n");

  const shutdown = async () => {
    console.log("\nShutting down...");
    await stopServer();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});

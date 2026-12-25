import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_PORT = process.env.PORT || "8000";

const SHARED_SERVICE_URLS = {
  AUTH_SERVICE: "http://127.0.0.1:8001",
  CHAT_SERVICE: "http://127.0.0.1:8002",
  AGENT_SERVICE: "http://127.0.0.1:8003",
  BILLING_SERVICE: "http://127.0.0.1:8004",
};

const SERVICES = [
  { name: "auth", dir: "services/auth", port: "8001", maxHeapMb: 96 },
  { name: "chat", dir: "services/chat", port: "8002", maxHeapMb: 80 },
  { name: "agent", dir: "services/agent", port: "8003", maxHeapMb: 224 },
  { name: "billing", dir: "services/billing", port: "8004", maxHeapMb: 80 },
  { name: "gateway", dir: "gateway", port: PUBLIC_PORT, maxHeapMb: 80 },
];

const children = [];
let shuttingDown = false;

const shutdown = (exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("[render] Shutting down all services...");
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(exitCode), 2000).unref();
};

const waitForService = async (name, port, timeoutMs = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) {
        console.log(`[render] ${name} is ready on :${port}`);
        return true;
      }
    } catch {
      // keep polling until listening
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  console.warn(`[render] ${name} did not respond within ${timeoutMs}ms, continuing...`);
  return false;
};

const startService = (svc) => {
  const env = {
    ...process.env,
    ...SHARED_SERVICE_URLS,
    PORT: svc.port,
    NODE_OPTIONS: `--max-old-space-size=${svc.maxHeapMb}`,
  };

  const child = spawn(process.execPath, ["index.js"], {
    cwd: path.join(__dirname, svc.dir),
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.log(`[${svc.name}] ${line}`);
    }
  });

  child.stderr.on("data", (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.error(`[${svc.name}] ${line}`);
    }
  });

  child.on("exit", (code, signal) => {
    console.error(`[render] ${svc.name} exited (code=${code}, signal=${signal})`);
    if (!shuttingDown) {
      shutdown(code || 1);
    }
  });

  children.push(child);
  return child;
};

process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

const main = async () => {
  console.log(`[render] Starting oneAI unified backend (gateway on :${PUBLIC_PORT})...`);

  const internalServices = SERVICES.filter((s) => s.name !== "gateway");
  const gatewayService = SERVICES.find((s) => s.name === "gateway");

  for (const svc of internalServices) {
    startService(svc);
  }

  await Promise.all(internalServices.map((svc) => waitForService(svc.name, svc.port)));
  startService(gatewayService);
};

main().catch((err) => {
  console.error("[render] Fatal startup error:", err);
  shutdown(1);
});

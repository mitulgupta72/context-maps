import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { initMapWithFallback, branchContextWithFallback, mergeContextsWithFallback } from "./server/lib/ai-fallback.ts";
import { initializeLlamaServer, shutdownLlamaServer } from "./server/lib/llama.ts";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json());

  // Initialize LLaMA server in background (optional, auto-fallback if fails)
  const llamaPort = Number(process.env.LLAMA_PORT || 8000);
  console.log("🤖 Initializing LLaMA server...");
  try {
    await initializeLlamaServer(llamaPort);
    console.log("✅ LLaMA server ready as fallback");
  } catch (error) {
    console.warn("⚠️  LLaMA server not available, will rely on Gemini:", error);
  }

  // Graceful shutdown
  process.on("SIGINT", async () => {
    console.log("\n🛑 Shutting down...");
    await shutdownLlamaServer();
    process.exit(0);
  });

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/init-map", async (req, res) => {
    try {
      const { prompt } = req.body;
      const result = await initMapWithFallback(prompt);
      res.json(result);
    } catch (error) {
      console.error("/api/init-map error:", error);
      res.status(500).json({ error: "Failed to generate map." });
    }
  });

  app.post("/api/branch-context", async (req, res) => {
    try {
      const { parentPrompt, parentResponse, userQuery } = req.body;
      const result = await branchContextWithFallback(parentPrompt, parentResponse, userQuery);
      res.json(result);
    } catch (error) {
      console.error("/api/branch-context error:", error);
      res.status(500).json({ error: "Failed to branch context." });
    }
  });

  app.post("/api/merge-contexts", async (req, res) => {
    try {
      const { nodes, guidelines } = req.body;
      const result = await mergeContextsWithFallback(nodes, guidelines);
      res.json(result);
    } catch (error) {
      console.error("/api/merge-contexts error:", error);
      res.status(500).json({ error: "Failed to merge contexts." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

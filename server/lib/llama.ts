import { spawn, ChildProcess } from "child_process";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class LlamaServer {
  private process: ChildProcess | null = null;
  private port: number;
  private modelPath: string;
  private isReady: boolean = false;

  constructor(port: number = Number(process.env.LLAMA_PORT || 8000)) {
    this.port = port;
    // Allow overriding model path via env var, otherwise use local project models folder
    this.modelPath = process.env.LLAMA_MODEL_PATH || path.join(__dirname, "../../models/llama-2-7b-chat.Q4_K_M.gguf");
  }

  /**
   * Start the llama-server process
   * This launches a subprocess running the llama.cpp OpenAI-compatible API
   */
  async start(): Promise<void> {
    const llamaBinary = process.env.LLAMA_SERVER_BINARY || path.join(__dirname, "../../llama.cpp/bin/llama-server");

    // Check if model exists
    if (!fs.existsSync(this.modelPath)) {
      throw new Error(`Model not found at ${this.modelPath}`);
    }

    console.log(`🚀 Starting llama-server on port ${this.port}`);
    console.log(`📦 Model: ${this.modelPath}`);

    this.process = spawn(llamaBinary, [
      "-m", this.modelPath,
      "-ngl", "99", // GPU offload (Mac Metal)
      "-t", "4", // 4 threads
      "-c", "4096", // Context size
      "-n", "1024", // Max tokens to generate
      "--host", "127.0.0.1",
      "--port", String(this.port),
    ]);

    this.process.stdout?.on("data", (data) => {
      const output = data.toString();
      console.log(`[llama-server] ${output}`);
    });

    this.process.stderr?.on("data", (data) => {
      const output = data.toString();
      console.error(`[llama-server] ${output}`);
    });

    this.process.on("error", (err) => {
      console.error("Failed to start llama-server:", err);
    });

    this.process.on("close", (code) => {
      console.log(`llama-server exited with code ${code}`);
      this.isReady = false;
    });

    await this.waitForServerReady();
  }

  private async waitForServerReady(): Promise<void> {
    const endpoint = `http://127.0.0.1:${this.port}/v1/models`;
    const deadline = Date.now() + 45000;

    while (Date.now() < deadline) {
      if (!this.process || this.process.killed) {
        throw new Error("llama-server process exited before becoming ready");
      }

      try {
        const response = await fetch(endpoint, { method: "GET" });
        if (response.ok || response.status === 404) {
          this.isReady = true;
          return;
        }
      } catch (err) {
        // Still starting up
      }

      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    throw new Error("llama-server did not become ready within 45 seconds");
  }

  /**
   * Stop the llama-server process
   */
  async stop(): Promise<void> {
    if (this.process) {
      this.process.kill("SIGTERM");
      this.isReady = false;
      console.log("✅ Stopped llama-server");
    }
  }

  /**
   * Call the llama-server API with a prompt
   * Compatible with OpenAI chat completions format
   */
  async generateCompletion(
    messages: Array<{ role: "user" | "assistant" | "system"; content: string }>,
    temperature: number = 0.7,
    maxTokens: number = 512
  ): Promise<string> {
    if (!this.isReady) {
      throw new Error("llama-server is not ready");
    }

    try {
      const response = await fetch(`http://127.0.0.1:${this.port}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "local",
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }

      const data = (await response.json()) as any;
      return data.choices?.[0]?.message?.content || "";
    } catch (error) {
      console.error("Llama generation error:", error);
      throw error;
    }
  }

  /**
   * Check if server is running and ready
   */
  isServerReady(): boolean {
    return this.isReady && this.process !== null && !this.process.killed;
  }
}

// Singleton instance
let llamaServer: LlamaServer | null = null;

export async function initializeLlamaServer(port: number = 8000): Promise<LlamaServer> {
  if (llamaServer && llamaServer.isServerReady()) {
    return llamaServer;
  }

  llamaServer = new LlamaServer(port);
  await llamaServer.start();
  return llamaServer;
}

export function getLlamaServer(): LlamaServer | null {
  return llamaServer;
}

export async function shutdownLlamaServer(): Promise<void> {
  if (llamaServer) {
    await llamaServer.stop();
    llamaServer = null;
  }
}

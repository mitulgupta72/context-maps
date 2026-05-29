import { initMap as geminiInitMap, branchContext as geminiBranchContext, mergeContexts as geminiMergeContexts } from "./gemini.ts";
import { getLlamaServer } from "./llama.ts";

async function callExternalLlama(messages: Array<{ role: string; content: string }>, port = 8000) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "local", messages, temperature: 0.7, max_tokens: 512 }),
    });

    if (!res.ok) {
      throw new Error(`llama-server HTTP error ${res.status}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || "";
  } catch (err) {
    console.warn("External LLaMA call failed:", err);
    throw err;
  }
}

export interface AIResponse {
  response: string;
  source: "gemini" | "llama";
}

/**
 * Try Gemini first, fallback to LLaMA if Gemini fails or quota exceeded
 */
export async function initMapWithFallback(prompt: string): Promise<AIResponse> {
  try {
    // Try Gemini first
    const result = await geminiInitMap(prompt);
    return {
      response: result.response,
      source: "gemini",
    };
  } catch (error) {
    console.warn("Gemini failed, trying LLaMA fallback:", error);

    // Fallback to LLaMA (in-process wrapper or external llama-server)
    const llamaServer = getLlamaServer();
    const systemPrompt = `You are an Enterprise Context-Mapping Engine. The user will provide a complex scenario or question.

Provide a single, comprehensive and generic response (just like a normal chat). 
Use rich Markdown formatting for readability. 
- Use clear headings (#) for sections.
- Use bullet points (*) or numbered lists for key takeaways.
- Use bold (**) for emphasizing critical terms.`;

    let response: string;

    if (llamaServer && llamaServer.isServerReady()) {
      response = await llamaServer.generateCompletion([
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt },
      ]);
    } else {
      // Try an external llama-server if available
      try {
        response = await callExternalLlama([
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ]);
      } catch (err) {
        throw new Error("Both Gemini and LLaMA are unavailable");
      }
    }

    return { response, source: "llama" };
  }
}

export async function branchContextWithFallback(
  parentPrompt: string,
  parentResponse: string,
  userQuery: string
): Promise<AIResponse> {
  try {
    // Try Gemini first
    const result = await geminiBranchContext(parentPrompt, parentResponse, userQuery);
    return {
      response: result.response,
      source: "gemini",
    };
  } catch (error) {
    console.warn("Gemini failed, trying LLaMA fallback:", error);

    const llamaServer = getLlamaServer();
    const systemPrompt = `You are an Enterprise Context-Mapping Engine. You are performing a "Deep Dive" based on a previous context.

Parent Context:
Prompt: ${parentPrompt}
Response: ${parentResponse}

Provide a comprehensive response that addresses the new query within the parent context.
Use rich Markdown formatting for readability with clear headings, bullet points, and bold for important terms.`;

    let response: string;

    if (llamaServer && llamaServer.isServerReady()) {
      response = await llamaServer.generateCompletion([
        { role: "system", content: systemPrompt },
        { role: "user", content: userQuery },
      ]);
    } else {
      try {
        response = await callExternalLlama([
          { role: "system", content: systemPrompt },
          { role: "user", content: userQuery },
        ]);
      } catch (err) {
        throw new Error("Both Gemini and LLaMA are unavailable");
      }
    }

    return { response, source: "llama" };
  }
}

export async function mergeContextsWithFallback(
  nodes: { prompt: string; response: string }[],
  guidelines?: string
): Promise<AIResponse> {
  try {
    // Try Gemini first
    const result = await geminiMergeContexts(nodes, guidelines);
    return {
      response: result.response,
      source: "gemini",
    };
  } catch (error) {
    console.warn("Gemini failed, trying LLaMA fallback:", error);

    const llamaServer = getLlamaServer();
    const systemPrompt = `You are an Enterprise Context-Mapping Engine. Synthesize multiple conversational contexts into a single "Collaborative Response".

Contexts to Merge:
${nodes.map((n, i) => `Context ${i + 1}:\nPrompt: ${n.prompt}\nResponse: ${n.response}`).join("\n\n")}

${guidelines ? `User Guidelines for Merge:\n${guidelines}\n` : ""}

Identify synergies between different views, potential conflicts, and synthesize a unified path forward.
Use rich Markdown formatting with clear headings, bullet points, and bold for important terms.`;

    let response: string;

    if (llamaServer && llamaServer.isServerReady()) {
      response = await llamaServer.generateCompletion([
        { role: "system", content: systemPrompt },
        { role: "user", content: "Synthesize these contexts." },
      ]);
    } else {
      try {
        response = await callExternalLlama([
          { role: "system", content: systemPrompt },
          { role: "user", content: "Synthesize these contexts." },
        ]);
      } catch (err) {
        throw new Error("Both Gemini and LLaMA are unavailable");
      }
    }

    return { response, source: "llama" };
  }
}

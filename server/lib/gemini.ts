// Minimal server-side Gemini wrapper stub.
// If you have Gemini credentials and want to enable it, replace these stubs
// with a real @google/genai client implementation.

export async function initMap(prompt: string) {
  throw new Error("Gemini not configured on this machine. Using LLaMA fallback.");
}

export async function branchContext(parentPrompt: string, parentResponse: string, userQuery: string) {
  throw new Error("Gemini not configured on this machine. Using LLaMA fallback.");
}

export async function mergeContexts(nodes: { prompt: string; response: string }[], guidelines?: string) {
  throw new Error("Gemini not configured on this machine. Using LLaMA fallback.");
}

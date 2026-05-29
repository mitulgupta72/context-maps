import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "AIzaSyBWjvwuZuo3Kiw6Q2ko2hWY98SKHiGgOtE" });

export interface GeminiResponse {
  response: string;
}

export const singleNodeSchema = {
  type: Type.OBJECT,
  properties: {
    response: {
      type: Type.STRING,
      description: "The comprehensive response to the user query",
    },
  },
  required: ["response"],
};

export async function initMap(prompt: string) {
  const systemInstruction = `You are an Enterprise Context-Mapping Engine. The user will provide a complex scenario or question. 
  
  Provide a single, comprehensive and generic response (just like a normal Gemini chat). 
  Ground your response in the provided internal company context if relevant.
  
  CRITICAL: Use rich Markdown formatting for readability. 
  - Use clear headings (#) for sections.
  - Use double newlines between paragraphs.
  - Use bullet points (*) or numbered lists for key takeaways.
  - Use bold (**) for emphasizing critical terms.
  
  Respond ONLY with a JSON object containing the "response" field.`;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      systemInstruction: { role: "system", parts: [{ text: systemInstruction }] },
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: singleNodeSchema as any,
    }
  });

  return JSON.parse(response.text);
}

export async function branchContext(parentPrompt: string, parentResponse: string, userQuery: string) {
  const systemInstruction = `You are an Enterprise Context-Mapping Engine. You are performing a "Deep Dive" based on a previous context.
  
  Parent Context:
  Prompt: ${parentPrompt}
  Response: ${parentResponse}
  
  New User Query: ${userQuery}
  
  Provide a single, comprehensive and generic response that addresses the new query within the parent context.
  Ground your response in the provided internal company context if relevant.
  
  CRITICAL: Use rich Markdown formatting for readability. 
  - Use clear headings (#) for sections.
  - Use double newlines between paragraphs.
  - Use bullet points (*) or numbered lists for key takeaways.
  - Use bold (**) for emphasizing critical terms.
  
  Respond ONLY with a JSON object containing the "response" field.`;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [{ role: "user", parts: [{ text: userQuery }] }],
    config: {
      systemInstruction: { role: "system", parts: [{ text: systemInstruction }] },
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: singleNodeSchema as any,
    }
  });

  return JSON.parse(response.text);
}

export async function mergeContexts(nodes: { prompt: string; response: string }[], guidelines?: string) {
  const systemInstruction = `You are an Enterprise Context-Mapping Engine. You are synthesizing multiple conversational contexts into a single "Collaborative Response".
  
  Contexts to Merge:
  ${nodes.map((n, i) => `Context ${i + 1}:\nPrompt: ${n.prompt}\nResponse: ${n.response}`).join("\n\n")}
  
  ${guidelines ? `User Guidelines for Merge:\n${guidelines}\n` : ""}
  
  CRITICAL: Ground your synthesis in the provided internal company context. 
  1. Identify synergies between the different conversational paths.
  2. Identify potential CONFLICTS or contradictory requirements.
  3. Synthesize a unified, collaborative path forward${guidelines ? " following the user's guidelines" : ""}.
  
  CRITICAL: Use rich Markdown formatting for readability. 
  - Use clear headings (#) for sections.
  - Use double newlines between paragraphs.
  - Use bullet points (*) or numbered lists for key takeaways.
  - Use bold (**) for emphasizing critical terms.
  
  Respond ONLY with a JSON object containing the "response" field.`;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [{ role: "user", parts: [{ text: "Synthesize the selected conversation contexts." }] }],
    config: {
      systemInstruction: { role: "system", parts: [{ text: systemInstruction }] },
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: singleNodeSchema as any,
    }
  });

  return JSON.parse(response.text);
}

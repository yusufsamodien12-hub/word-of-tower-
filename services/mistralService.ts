
import { GoogleGenAI, Type } from "@google/genai";

export type AIProvider = 'face-node' | 'openrouter' | 'gemini-core';

export interface AIResponse {
  text: string;
  functionCalls: Array<{ name: string; args: any }>;
  provider: AIProvider;
  debugInfo?: string;
  latency?: number;
}

export class MistralAI {
  // Proxy endpoint hosted on Cloudflare
  private proxyUrl = "https://holy-sky-05f7.yusufsamodien12.workers.dev/";
  
  // Provided Authorization Tokens
  private faceToken = "uOkNrnfnRFBK7LIpnZxdZE6rrcUDoNoU";
  private routerKey = "sk-pCc168E4GhNfeTSfxTii0NGmARQ4e";

  async processCommand(
    command: string, 
    currentState: any, 
    preferredProvider: AIProvider | 'auto' = 'auto'
  ): Promise<AIResponse> {
    const start = performance.now();
    
    // Define the sequence of providers to attempt
    const providersToTry: ('face-node' | 'openrouter')[] = [];
    if (preferredProvider === 'face-node') providersToTry.push('face-node');
    else if (preferredProvider === 'openrouter') providersToTry.push('openrouter');
    else if (preferredProvider === 'auto') providersToTry.push('face-node', 'openrouter');

    for (const provider of providersToTry) {
      try {
        const result = await this.callProxy(command, currentState, provider);
        return { ...result, latency: Math.round(performance.now() - start) };
      } catch (err: any) {
        console.warn(`${provider} handshake failed:`, err.message);
        continue; // Failover to the next available provider
      }
    }

    // Ultimate fallback if Mistral/OpenRouter nodes are unavailable
    return await this.processWithGemini(command, currentState);
  }

  private async callProxy(command: string, currentState: any, provider: 'face-node' | 'openrouter') {
    const isFace = provider === 'face-node';
    
    // Prepare the payload and routing headers
    const response = await fetch(this.proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Securely pass the correct token for the chosen node
        'Authorization': `Bearer ${isFace ? this.faceToken : this.routerKey}`,
        // Signal the Cloudflare proxy which backend to route to
        'X-Secret-Name': isFace ? 'face' : 'router'
      },
      body: JSON.stringify({
        // Model names vary between native Mistral and OpenRouter
        model: isFace ? "mistral-large-latest" : "mistralai/mistral-large",
        messages: [
          { 
            role: "system", 
            content: "You are the World26 Architect. Translate user intent into 3D objects. Always use the add_object function for any construction request." 
          },
          { role: "user", content: command }
        ],
        tools: [{
          type: "function",
          function: {
            name: "add_object",
            description: "Adds a 3D object to the world.",
            parameters: {
              type: "object",
              properties: {
                objectType: { type: "string", enum: ["building", "tree", "rock", "npc", "monument", "road"] },
                position: { type: "array", items: { type: "number" } },
                color: { type: "string" },
                scale: { type: "array", items: { type: "number" } }
              },
              required: ["objectType", "position", "color"]
            }
          }
        }]
      })
    });

    if (!response.ok) {
      throw new Error(`${provider} request failed with status: ${response.status}`);
    }

    const data = await response.json();
    const msg = data.choices[0].message;
    
    return {
      text: msg.content || `${provider} execution complete.`,
      functionCalls: this.parseToolCalls(msg.tool_calls),
      provider: provider
    };
  }

  private parseToolCalls(calls: any[]) {
    if (!calls) return [];
    return calls.map(tc => ({
      name: tc.function.name,
      args: typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments) : tc.function.arguments
    }));
  }

  private async processWithGemini(command: string, currentState: any): Promise<AIResponse> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Architect instruction: ${command}`,
      config: {
        systemInstruction: "You are the backup architect for World26. Construct 3D entities using add_object tools.",
        tools: [{
          functionDeclarations: [{
            name: "add_object",
            parameters: {
              type: Type.OBJECT,
              properties: {
                objectType: { type: Type.STRING },
                position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                color: { type: Type.STRING }
              }
            }
          }]
        }]
      }
    });

    return {
      text: response.text || "Gemini fallback sequence confirmed.",
      functionCalls: response.functionCalls || [],
      provider: 'gemini-core' as AIProvider
    };
  }
}

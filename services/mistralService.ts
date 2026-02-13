
export type AIProvider = 'face-node' | 'openrouter';

export interface AIResponse {
  text: string;
  functionCalls: Array<{ name: string; args: any }>;
  provider: AIProvider;
  latency?: number;
}

export class MistralAI {
  private proxyUrl = "https://holy-sky-05f7.yusufsamodien12.workers.dev/";
  private faceToken = "uOkNrnfnRFBK7LIpnZxdZE6rrcUDoNoU";
  private routerKey = "sk-pCc168E4GhNfeTSfxTii0NGmARQ4e";

  async processCommand(
    command: string, 
    currentState: any, 
    memoryContext: { lessons: string[], knowledge: string[] },
    objectiveContext?: { trial: number; max: number; task: string },
    preferredProvider: AIProvider | 'auto' = 'auto'
  ): Promise<AIResponse> {
    const start = performance.now();
    
    const providersToTry: AIProvider[] = preferredProvider === 'auto' 
      ? ['face-node', 'openrouter'] 
      : [preferredProvider];

    for (const provider of providersToTry) {
      try {
        const result = await this.callProxy(command, currentState, provider, memoryContext, objectiveContext);
        return { ...result, latency: Math.round(performance.now() - start) };
      } catch (err: any) {
        console.warn(`${provider} link failed:`, err.message);
        continue;
      }
    }
    throw new Error("Neural links severed.");
  }

  private async callProxy(
    command: string, 
    currentState: any, 
    provider: AIProvider,
    memoryContext: { lessons: string[], knowledge: string[] },
    objectiveContext?: { trial: number; max: number; task: string }
  ) {
    const isFace = provider === 'face-node';
    
    const systemPrompt = `You are the World26 Architect.
    
    ${objectiveContext ? `
    OBJECTIVE MODE ACTIVE:
    - Primary Goal: ${objectiveContext.task}
    - Progress: Trial ${objectiveContext.trial} of ${objectiveContext.max}
    - Strategy: Review lessons from previous trials to improve the build.
    ` : ''}
    
    NEURAL MEMORY (From Cloudflare Storage):
    - Lessons: ${memoryContext.lessons.slice(-8).join(' | ') || 'None yet.'}
    - Knowledge: ${memoryContext.knowledge.join(' | ') || 'None yet.'}
    
    TOOLS:
    - add_object: Place geometry.
    - record_lesson: Log a mistake to be saved to Neural Storage.
    - evaluate_objective: Complete the current loop.`;

    const response = await fetch(this.proxyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${isFace ? this.faceToken : this.routerKey}`,
        'X-Secret-Name': isFace ? 'face' : 'router'
      },
      body: JSON.stringify({
        model: isFace ? "mistral-large-latest" : "mistralai/mistral-large",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `World Objects: ${currentState.objects.length}. Task: ${command}` }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "add_object",
              description: "Adds 3D geometry.",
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
          },
          {
            type: "function",
            function: {
              name: "record_lesson",
              description: "Saves a finding to Neural Storage Proxy.",
              parameters: {
                type: "object",
                properties: { lesson: { type: "string" } },
                required: ["lesson"]
              }
            }
          },
          {
            type: "function",
            function: {
              name: "evaluate_objective",
              description: "Completes the objective loop.",
              parameters: {
                type: "object",
                properties: {
                  isComplete: { type: "boolean" },
                  summary: { type: "string" }
                }
              }
            }
          }
        ]
      })
    });

    if (!response.ok) throw new Error(`${provider} failed`);

    const data = await response.json();
    const msg = data.choices[0].message;
    const toolCalls = msg.tool_calls || [];

    return {
      text: msg.content || "Construction phase active.",
      functionCalls: toolCalls.map((tc: any) => ({
        name: tc.function.name,
        args: JSON.parse(tc.function.arguments)
      })),
      provider
    };
  }
}

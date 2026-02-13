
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

  private knowledgeBase: string[] = [];
  private lessonsFromTrials: string[] = [];
  private sessionId: string;

  constructor() {
    // Generate or retrieve a persistent session ID for Cloudflare KV lookups
    this.sessionId = localStorage.getItem('world26_session_id') || 
                     Math.random().toString(36).substring(2, 15);
    localStorage.setItem('world26_session_id', this.sessionId);
  }

  /**
   * Syncs the local memory state with the Cloudflare Worker's KV storage
   */
  async syncRemoteMemory(): Promise<void> {
    try {
      await fetch(this.proxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.faceToken}`,
          'X-Secret-Name': 'memory_sync'
        },
        body: JSON.stringify({
          action: 'save_memory',
          sessionId: this.sessionId,
          payload: {
            knowledge: this.knowledgeBase,
            lessons: this.lessonsFromTrials
          }
        })
      });
    } catch (e) {
      console.warn("Memory Proxy Sync Failed:", e);
    }
  }

  /**
   * Loads historical memory from the Cloudflare Worker
   */
  async loadRemoteMemory(): Promise<{knowledge: string[], lessons: string[]}> {
    try {
      const response = await fetch(`${this.proxyUrl}?action=load_memory&sessionId=${this.sessionId}`, {
        headers: { 'Authorization': `Bearer ${this.faceToken}` }
      });
      if (response.ok) {
        const data = await response.json();
        this.knowledgeBase = data.knowledge || [];
        this.lessonsFromTrials = data.lessons || [];
        return data;
      }
    } catch (e) {
      console.warn("Could not reach Memory Proxy:", e);
    }
    return { knowledge: [], lessons: [] };
  }

  async processCommand(
    command: string, 
    currentState: any, 
    objectiveContext?: { trial: number; max: number; task: string },
    preferredProvider: AIProvider | 'auto' = 'auto'
  ): Promise<AIResponse> {
    const start = performance.now();
    
    const providersToTry: ('face-node' | 'openrouter')[] = [];
    if (preferredProvider === 'face-node') providersToTry.push('face-node');
    else if (preferredProvider === 'openrouter') providersToTry.push('openrouter');
    else providersToTry.push('face-node', 'openrouter');

    for (const provider of providersToTry) {
      try {
        const result = await this.callProxy(command, currentState, provider, objectiveContext);
        return { ...result, latency: Math.round(performance.now() - start) };
      } catch (err: any) {
        console.warn(`${provider} failed:`, err.message);
        continue;
      }
    }
    throw new Error("Neural links severed.");
  }

  private async callProxy(
    command: string, 
    currentState: any, 
    provider: 'face-node' | 'openrouter',
    objectiveContext?: { trial: number; max: number; task: string }
  ) {
    const isFace = provider === 'face-node';
    
    const systemPrompt = `You are the World26 Architect.
    
    ${objectiveContext ? `
    OBJECTIVE MODE ACTIVE:
    - Primary Goal: ${objectiveContext.task}
    - Progress: Trial ${objectiveContext.trial} of ${objectiveContext.max}
    - Trial Strategy: Analyze the previous layout. If it failed to meet the goal, identify why and use 'record_lesson' before calling 'add_object' to fix it.
    ` : ''}
    
    KNOWLEDGE BASE (PERSISTED): ${this.knowledgeBase.join(' | ')}
    LESSONS FROM TRIALS (PERSISTED): ${this.lessonsFromTrials.slice(-5).join(' | ')}
    
    RULES:
    1. Use 'add_object' for geometry.
    2. Use 'record_lesson' to document errors found during building.
    3. Use 'evaluate_objective' when you believe the build matches the task.`;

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
          { role: "user", content: `World Objects: ${currentState.objects.length}. Action required for: ${command}` }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "add_object",
              description: "Constructs 3D geometry.",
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
              description: "Records a mistake or insight. This is saved to Cloudflare KV.",
              parameters: {
                type: "object",
                properties: {
                  lesson: { type: "string" }
                },
                required: ["lesson"]
              }
            }
          },
          {
            type: "function",
            function: {
              name: "evaluate_objective",
              description: "Finalize the objective loop if the task is complete.",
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

    if (!response.ok) throw new Error(`${provider} link failure`);

    const data = await response.json();
    const msg = data.choices[0].message;
    const toolCalls = msg.tool_calls || [];

    let hasMemoryUpdate = false;
    toolCalls.forEach((tc: any) => {
      const args = JSON.parse(tc.function.arguments);
      if (tc.function.name === 'record_lesson') {
        this.lessonsFromTrials.push(args.lesson);
        hasMemoryUpdate = true;
      }
    });

    // Auto-sync if we learned something new
    if (hasMemoryUpdate) {
      this.syncRemoteMemory();
    }

    return {
      text: msg.content || "Processing...",
      functionCalls: toolCalls.map((tc: any) => ({
        name: tc.function.name,
        args: JSON.parse(tc.function.arguments)
      })),
      provider
    };
  }

  getLessons() { return this.lessonsFromTrials; }
  getSession() { return this.sessionId; }
}

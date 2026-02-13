
export interface MemoryState {
  knowledge: string[];
  lessons: string[];
}

export class MemoryProxy {
  private storageProxyUrl = "https://restless-meadow-3465.yusufsamodien12.workers.dev/";
  private storageKey = "world26_storage_v1";
  private sessionId: string;

  constructor() {
    this.sessionId = localStorage.getItem('world26_session_id') || 
                     Math.random().toString(36).substring(2, 15);
    localStorage.setItem('world26_session_id', this.sessionId);
  }

  async save(state: MemoryState): Promise<boolean> {
    try {
      const response = await fetch(this.storageProxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-ID': this.sessionId,
          'X-Storage-Key': this.storageKey
        },
        body: JSON.stringify({
          action: 'write',
          data: state
        })
      });
      return response.ok;
    } catch (e) {
      console.error("Neural Storage Write Error:", e);
      return false;
    }
  }

  async load(): Promise<MemoryState> {
    const defaultState: MemoryState = { knowledge: [], lessons: [] };
    try {
      const url = new URL(this.storageProxyUrl);
      url.searchParams.append('sessionId', this.sessionId);
      url.searchParams.append('action', 'read');

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'X-Storage-Key': this.storageKey
        }
      });

      if (response.ok) {
        const data = await response.json();
        // Ensure the returned data matches the expected interface
        return {
          lessons: Array.isArray(data.lessons) ? data.lessons : [],
          knowledge: Array.isArray(data.knowledge) ? data.knowledge : []
        };
      }
    } catch (e) {
      console.warn("Neural Storage Link: Falling back to local buffer.", e);
    }
    return defaultState;
  }

  getSessionId() {
    return this.sessionId;
  }
}

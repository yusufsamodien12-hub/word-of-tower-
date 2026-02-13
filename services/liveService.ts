
import { GoogleGenAI, LiveServerMessage, Modality, Blob, Type } from '@google/genai';

export class LiveArchitect {
  private session: any;
  private audioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private sources: Set<AudioBufferSourceNode> = new Set();

  constructor() {}

  async connect(onCommand: (name: string, args: any) => void, onTranscript: (text: string) => void) {
    // Creating a new GoogleGenAI instance right before connecting ensures updated API key usage.
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const sessionPromise = ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      callbacks: {
        onopen: () => {
          const source = inputCtx.createMediaStreamSource(stream);
          const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
          scriptProcessor.onaudioprocess = (e) => {
            const inputData = e.inputBuffer.getChannelData(0);
            const pcmBlob = this.createBlob(inputData);
            // Using sessionPromise.then to avoid stale closures and race conditions.
            sessionPromise.then((s: any) => s.sendRealtimeInput({ media: pcmBlob }));
          };
          source.connect(scriptProcessor);
          scriptProcessor.connect(inputCtx.destination);
        },
        onmessage: async (message: LiveServerMessage) => {
          // Handle model interruption
          if (message.serverContent?.interrupted) {
            for (const source of this.sources.values()) {
              source.stop();
              this.sources.delete(source);
            }
            this.nextStartTime = 0;
          }

          if (message.toolCall) {
            for (const fc of message.toolCall.functionCalls) {
              onCommand(fc.name, fc.args);
              sessionPromise.then((s: any) => s.sendToolResponse({
                functionResponses: { id: fc.id, name: fc.name, response: { result: "ok" } }
              }));
            }
          }

          const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (base64Audio && this.audioContext) {
            // Tracking nextStartTime for smooth, gapless audio playback.
            this.nextStartTime = Math.max(this.nextStartTime, this.audioContext.currentTime);
            const audioBuffer = await this.decodeAudioData(this.decode(base64Audio), this.audioContext, 24000, 1);
            const source = this.audioContext.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(this.audioContext.destination);
            
            source.addEventListener('ended', () => {
              this.sources.delete(source);
            });

            source.start(this.nextStartTime);
            this.nextStartTime += audioBuffer.duration;
            this.sources.add(source);
          }
          
          if (message.serverContent?.outputTranscription) {
            onTranscript(message.serverContent.outputTranscription.text);
          }
        },
        // Mandatory error handling as per SDK guidelines.
        onerror: (e: ErrorEvent) => {
          console.debug('Live Architect Link Error:', e);
        },
        // Mandatory close handling as per SDK guidelines.
        onclose: (e: CloseEvent) => {
          console.debug('Live Architect Link Closed:', e);
        },
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        outputAudioTranscription: {},
        systemInstruction: "You are the World26 Architect. You build 3D worlds in real-time. Call tools like add_object and update_environment to shape the world as the user describes it. Be creative and descriptive.",
        tools: [{
          functionDeclarations: [
            {
              name: 'add_object',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  objectType: { type: Type.STRING, enum: ['building', 'tree', 'rock', 'npc', 'monument', 'road'] },
                  position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  color: { type: Type.STRING }
                },
                required: ['objectType', 'position', 'color']
              }
            },
            {
              name: 'update_environment',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  weather: { type: Type.STRING, enum: ['sunny', 'rainy', 'stormy', 'foggy', 'cloudy'] },
                  timeOfDay: { type: Type.NUMBER }
                }
              }
            }
          ]
        }]
      }
    });

    this.session = await sessionPromise;
  }

  private createBlob(data: Float32Array): Blob {
    const int16 = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) int16[i] = data[i] * 32768;
    return { data: this.encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' };
  }

  // Optimized manual base64 decoding following the @google/genai guidelines.
  private decode(base64: string) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  // Optimized manual base64 encoding following the @google/genai guidelines.
  private encode(bytes: Uint8Array) {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private async decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
    return buffer;
  }

  stop() {
    this.session?.close();
    this.sources.forEach(s => {
      try { s.stop(); } catch(e) {}
    });
    this.sources.clear();
  }
}

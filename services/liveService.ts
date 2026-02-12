
import { GoogleGenAI, LiveServerMessage, Modality, Blob, Type } from '@google/genai';

export class LiveArchitect {
  private ai: any;
  private session: any;
  private audioContext: AudioContext | null = null;
  private nextStartTime = 0;
  private sources: Set<AudioBufferSourceNode> = new Set();

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async connect(onCommand: (name: string, args: any) => void, onTranscript: (text: string) => void) {
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const sessionPromise = this.ai.live.connect({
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
            source.start(this.nextStartTime);
            this.nextStartTime += audioBuffer.duration;
            this.sources.add(source);
          }
          
          if (message.serverContent?.outputTranscription) {
            onTranscript(message.serverContent.outputTranscription.text);
          }
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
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

  // Manual base64 decoding as per SDK guidelines.
  private decode(base64: string) { return new Uint8Array(atob(base64).split('').map(c => c.charCodeAt(0))); }
  // Manual base64 encoding as per SDK guidelines.
  private encode(bytes: Uint8Array) { return btoa(Array.from(bytes).map(b => String.fromCharCode(b)).join('')); }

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
    this.sources.forEach(s => s.stop());
    this.sources.clear();
  }
}

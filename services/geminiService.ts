
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

const WORLD_FUNCTIONS: FunctionDeclaration[] = [
  {
    name: 'add_object',
    description: 'Adds a new 3D object to the world simulation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objectType: {
          type: Type.STRING,
          description: 'Type of object to add (building, tree, rock, npc, monument, road).',
        },
        position: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: 'X, Y, Z coordinates for placement. Ground is Y=0.',
        },
        scale: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: 'X, Y, Z scale factors.',
        },
        color: {
          type: Type.STRING,
          description: 'Hex color string for the object.',
        },
      },
      required: ['objectType', 'position', 'color'],
    },
  },
  {
    name: 'update_environment',
    description: 'Changes the global environment settings like weather and time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        weather: {
          type: Type.STRING,
          description: 'Weather condition (sunny, rainy, stormy, foggy, cloudy).',
        },
        timeOfDay: {
          type: Type.NUMBER,
          description: 'Time of day from 0.0 to 24.0.',
        },
      },
    },
  },
  {
    name: 'clear_world',
    description: 'Removes all objects from the world to start fresh.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  }
];

export class WorldAI {
  private ai: GoogleGenAI;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  }

  async processCommand(command: string, currentState: any) {
    try {
      const response = await this.ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `The current world state is: ${JSON.stringify(currentState)}. User command: ${command}`,
        config: {
          systemInstruction: `You are the architect of World26, a 3D simulation engine. 
          Your goal is to translate user creative commands into precise function calls. 
          - Create vibrant, diverse environments. 
          - If a user asks for a "city", call add_object multiple times for various buildings.
          - If they ask for "nature", add trees and rocks.
          - Always provide a conversational confirmation of what you've built.`,
          tools: [{ functionDeclarations: WORLD_FUNCTIONS }],
          thinkingConfig: { thinkingBudget: 4000 }
        },
      });

      return {
        text: response.text || "Command executed.",
        functionCalls: response.functionCalls || []
      };
    } catch (error) {
      console.error("Gemini AI Error:", error);
      throw error;
    }
  }
}

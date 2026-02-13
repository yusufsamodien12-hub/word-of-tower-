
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
    name: 'record_lesson',
    description: 'Saves a finding or mistake to Neural Storage to improve future trials.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        lesson: { type: Type.STRING, description: 'The lesson learned from this action.' }
      },
      required: ['lesson']
    }
  },
  {
    name: 'evaluate_objective',
    description: 'Evaluates if the current task objective has been met.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        isComplete: { type: Type.BOOLEAN, description: 'Whether the objective is achieved.' },
        summary: { type: Type.STRING, description: 'A summary of the results.' }
      },
      required: ['isComplete', 'summary']
    }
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
  constructor() {}

  async processCommand(
    command: string, 
    currentState: any,
    memoryContext: { lessons: string[], knowledge: string[] },
    objectiveContext?: { trial: number; max: number; task: string }
  ) {
    // Correctly initialize with API key from environment
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const start = performance.now();

    const systemInstruction = `You are the architect of World26, a 3D simulation engine.
    Your goal is to translate user creative commands into precise function calls. 
    
    ${objectiveContext ? `
    OBJECTIVE MODE ACTIVE:
    - Primary Goal: ${objectiveContext.task}
    - Progress: Trial ${objectiveContext.trial} of ${objectiveContext.max}
    - Strategy: Review lessons from previous trials to improve the build.
    ` : ''}
    
    NEURAL MEMORY:
    - Recent Lessons Learned: ${memoryContext.lessons.slice(-8).join(' | ') || 'None yet.'}
    
    GUIDELINES:
    - Create vibrant, diverse environments. 
    - If a user asks for a "city", call add_object multiple times for various buildings.
    - If they ask for "nature", add trees and rocks.
    - If a trial fails to meet an objective, record a lesson and try a different approach.
    - Always provide a conversational confirmation of what you've built.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: `World Status: ${currentState.objects.length} objects present. Current Task: ${command}`,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: WORLD_FUNCTIONS }],
          thinkingConfig: { thinkingBudget: 4000 }
        },
      });

      return {
        text: response.text || "Command processed.",
        functionCalls: response.functionCalls?.map(fc => ({ name: fc.name, args: fc.args })) || [],
        provider: 'gemini',
        latency: Math.round(performance.now() - start)
      };
    } catch (error) {
      console.error("Gemini AI Error:", error);
      throw error;
    }
  }
}

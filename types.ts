
export type ObjectType = 'building' | 'tree' | 'rock' | 'water' | 'npc' | 'road' | 'light' | 'monument';

export interface WorldObject {
  id: string;
  type: ObjectType;
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  metadata?: Record<string, any>;
}

export interface EnvironmentState {
  weather: 'sunny' | 'rainy' | 'stormy' | 'foggy' | 'cloudy';
  timeOfDay: number;
  gravity: number;
}

export interface SimulationState {
  objects: WorldObject[];
  environment: EnvironmentState;
}

export interface ObjectiveState {
  task: string;
  status: 'idle' | 'active' | 'evaluating' | 'refining' | 'completed';
  trialCount: number;
  maxTrials: number;
  lessonsLearned: string[];
  isContinuous: boolean;
}

export interface WorldAction {
  type: 'ADD_OBJECT' | 'REMOVE_OBJECT' | 'UPDATE_ENVIRONMENT' | 'CLEAR_WORLD';
  payload: any;
}

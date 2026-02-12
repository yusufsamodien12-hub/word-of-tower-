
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
  timeOfDay: number; // 0 to 24
  gravity: number;
}

export interface SimulationState {
  objects: WorldObject[];
  environment: EnvironmentState;
}

export interface WorldAction {
  type: 'ADD_OBJECT' | 'REMOVE_OBJECT' | 'UPDATE_ENVIRONMENT' | 'CLEAR_WORLD';
  payload: any;
}

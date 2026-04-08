export type QuestionType =
  | 'PHOTO_ID'
  | 'MULTIPLE_CHOICE'
  | 'TRUE_FALSE'
  | 'COUNTING'
  | 'MAP';

export interface Question {
  id: string;
  world: number;
  stage: number;
  type: QuestionType;
  question: string;
  imageKey?: string; // key matching a preloaded Phaser texture
  options: string[];
  answer: string;
  fact: string;
}

export interface World {
  id: number;
  name: string;
  subtitle: string;
  bgKey: string;       // background texture key for this world
  accentColor: number; // Phaser hex color for UI theming
  stages: Stage[];
}

export interface Stage {
  world: number;
  stage: number;
  label: string;
  questions: Question[];
  unlocked: boolean;
}

export interface GameState {
  lives: number;
  score: number;
  currentWorld: number;
  currentStage: number;
  highScore: number;
}

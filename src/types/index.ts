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
  question: string;       // English
  questionMM?: string;    // Burmese
  imageKey?: string;
  options: string[];      // English options
  optionsMM?: string[];   // Burmese options (same order as options[])
  answer: string;         // must match one of options exactly
  fact: string;           // English fun fact
  factMM?: string;        // Burmese fun fact
}

export interface World {
  id: number;
  name: string;
  nameMM: string;
  subtitle: string;
  subtitleMM: string;
  bgKey: string;
  accentColor: number;
  stages: Stage[];
}

export interface Stage {
  world: number;
  stage: number;
  label: string;
  questions: Question[];
}

export interface GameState {
  lives: number;
  score: number;
  currentWorld: number;
  currentStage: number;
  highScore: number;
}

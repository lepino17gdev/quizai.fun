
export type QuestionType = 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER';
export type TimeLimitType = 'PER_QUESTION' | 'TOTAL_DURATION';
export type GameMode = 'BATTLE' | 'EXAM';

export interface Question {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  optionImages?: string[]; // Array of Base64 strings matching options index
  correctAnswer: string;
  explanation?: string;
  points: number;
  timeLimit: number; // in seconds
  imageUrl?: string; // Diagram/drawing for the question itself
  source?: 'ai' | 'quizmaster';
}

export interface Course {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  tags: string[];
  questions: Question[];
  sourcePdfName?: string;
  userId: string;
  timeLimitType: TimeLimitType;
  totalDuration?: number;
  mode: GameMode;
  isPublic?: boolean;
}

export interface GameParticipant {
  id: string;
  name: string;
  score: number;
  streak: number;
  lastAnswerCorrect: boolean | null;
  answersHistory?: (boolean | null)[]; // Track correctness per question index
  avatar: string;
  finished?: boolean;
}

export interface GameSession {
  pin: string;
  courseId: string;
  status: 'LOBBY' | 'QUESTION' | 'RESULTS' | 'LEADERBOARD' | 'FINISHED' | 'REPORT';
  currentQuestionIndex: number;
  participants: GameParticipant[];
  startTime: number;
  answerStats?: number[]; // Count of answers for each option
  timeLimitType?: TimeLimitType;
  mode: GameMode;
}

// UserProfile interface added to resolve import errors in DatabaseService
export interface UserProfile {
  id: string;
  email: string;
  name?: string;
  avatar?: string;
  role?: 'free' | 'pro';
  createdAt?: number;
}

export interface ApiKey {
  id: string;
  name: string;
  key: string;
  userId: string;
}

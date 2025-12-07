export interface Slide {
  id: number;
  title: string;
  content: string;
  imagePrompt: string;
  imageUrl?: string; // Base64 data URI
}

export enum AppState {
  IDLE = 'IDLE',
  GENERATING_STRUCTURE = 'GENERATING_STRUCTURE',
  GENERATING_ASSETS = 'GENERATING_ASSETS',
  READY = 'READY',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface VoiceConfig {
  voiceName: string;
}
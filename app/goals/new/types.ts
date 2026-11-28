export type GoalType = 'HABIT' | 'TASKLIST' | 'COUNTER' | 'STREAK' | 'CUMULATIVE' | 'SONG' | 'SONG_YOUTUBE';

export interface Stanza {
  title: string;
  description: string;
  start?: string;
  end?: string;
  text?: string;
}

export interface Category {
  name: string;
  emoji: string;
  id?: string;
}

export interface GoalTypeOption {
  value: string;
  label: string;
  description: string;
  emoji: string;
  accent?: string;
}

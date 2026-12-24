/** Zombie Survival difficulty. The host's choice decides the horde in co-op. */
export interface Difficulty {
  id: 'easy' | 'normal' | 'hard';
  label: string;
  note: string;
  hp: number;
  damage: number;
  speed: number;
  count: number;
}

export const DIFFICULTIES: Difficulty[] = [
  { id: 'easy', label: 'Easy', note: 'Fewer, weaker, slower zombies.', hp: 0.7, damage: 0.55, speed: 0.9, count: 0.75 },
  { id: 'normal', label: 'Normal', note: 'The standard horde.', hp: 1, damage: 1, speed: 1, count: 1 },
  { id: 'hard', label: 'Hard', note: 'More zombies that hit harder, move faster and take more shots.', hp: 1.35, damage: 1.5, speed: 1.08, count: 1.3 },
];

export const difficulty = (id: string | null | undefined): Difficulty =>
  DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1]!;

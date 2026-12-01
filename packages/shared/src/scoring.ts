import type { RankingEntry, ScoreInput, ScoreResult } from './types.js';

const bounded = (value: number) => Math.min(100, Math.max(0, value));

export function calculatePerformanceScore(input: ScoreInput): ScoreResult {
  const goal = input.goalProgress;
  const completion = input.completionRate;
  const quality = input.qualityScore ?? null;
  if (goal === null || completion === null) {
    return { score: null, methodology: 'UNAVAILABLE', weights: { goal: 0, completion: 0, quality: 0 } };
  }
  if (quality === null) {
    const weights = { goal: 7 / 9, completion: 2 / 9, quality: 0 };
    return {
      score: Number((bounded(goal) * weights.goal + bounded(completion) * weights.completion).toFixed(2)),
      methodology: 'GOAL_COMPLETION',
      weights,
    };
  }
  const weights = { goal: 0.7, completion: 0.2, quality: 0.1 };
  return {
    score: Number((bounded(goal) * weights.goal + bounded(completion) * weights.completion + bounded(quality) * weights.quality).toFixed(2)),
    methodology: 'GOAL_COMPLETION_QUALITY',
    weights,
  };
}

export function rankEntries(entries: Omit<RankingEntry, 'currentPosition' | 'movement' | 'movementDelta'>[]): RankingEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.score === null && b.score === null) return a.displayName.localeCompare(b.displayName, 'pt-BR');
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score || a.displayName.localeCompare(b.displayName, 'pt-BR');
  });
  let position = 0;
  let priorScore: number | null | undefined;
  return sorted.map((entry, index) => {
    if (entry.score === null) {
      return { ...entry, currentPosition: null, movement: 'NEW', movementDelta: null };
    }
    if (priorScore !== entry.score) position = index + 1;
    priorScore = entry.score;
    const previous = entry.previousPosition;
    const delta = previous === null ? null : previous - position;
    return {
      ...entry,
      currentPosition: position,
      movement: previous === null ? 'NEW' : delta! > 0 ? 'UP' : delta! < 0 ? 'DOWN' : 'SAME',
      movementDelta: delta,
    };
  });
}


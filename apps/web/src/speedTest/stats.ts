// Turns the speed test's measurements into a verdict against the roadmap's target (5.3: a move in under 3 seconds).
export const TARGET_MS = 3000;

export type MoveTiming = Readonly<{
  /** Null when the model answered with no tokens at all. */
  firstTokenMs: number | null;
  totalMs: number;
  tokens: number;
  answer: string;
  legal: boolean;
}>;

export type Summary = Readonly<{
  runs: number;
  medianMs: number;
  slowestMs: number;
  medianFirstTokenMs: number | null;
  /** Generation speed after the first token, so reading the question is not counted. */
  tokensPerSecond: number;
  legalAnswers: number;
  passes: boolean;
}>;

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("No values");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Summarises the measured moves. The warm-up move must be left out by the caller. */
export function summarise(moves: readonly MoveTiming[]): Summary {
  if (moves.length === 0) throw new Error("No measured moves");
  const started = moves.filter((move): move is MoveTiming & { firstTokenMs: number } => move.firstTokenMs !== null);
  // The first token ends the reading of the question; the tokens after it are the generation that is timed.
  const generated = started.reduce((sum, move) => sum + move.tokens - 1, 0);
  const seconds = started.reduce((sum, move) => sum + move.totalMs - move.firstTokenMs, 0) / 1000;
  const medianMs = median(moves.map((move) => move.totalMs));
  return {
    runs: moves.length,
    medianMs,
    slowestMs: Math.max(...moves.map((move) => move.totalMs)),
    medianFirstTokenMs: started.length ? median(started.map((move) => move.firstTokenMs)) : null,
    tokensPerSecond: seconds > 0 ? generated / seconds : 0,
    legalAnswers: moves.filter((move) => move.legal).length,
    passes: medianMs < TARGET_MS
  };
}

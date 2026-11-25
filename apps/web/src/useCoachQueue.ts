import { useEffect, useMemo, useReducer, useRef } from "react";
import type { ArchivedHand } from "./handArchive.js";
import { nextToAnalyze, roundEquity } from "./handAnalysis.js";
import { batchEquities } from "./odds.js";
import { useOddsState } from "./useOdds.js";

/**
 * Works out, one saved hand at a time (newest first), your chance to win at each of your decisions,
 * and hands the numbers to `onEquities`. It runs in the odds worker. If no worker can answer
 * (missing, blocked, or failing), it counts on the page instead, one hand per timer tick so the
 * page stays responsive, so the coach and the Stats numbers still arrive.
 *
 * A hand is tried once per page visit, so a hand that cannot be worked out or stored never blocks
 * the hands behind it.
 */
export function useCoachQueue(archive: readonly ArchivedHand[], onEquities: (handId: string, equities: number[]) => void): void {
  const attempted = useRef(new Set<string>());
  const [skipped, skip] = useReducer((count: number) => count + 1, 0);
  const next = useMemo(() => nextToAnalyze(archive, attempted.current), [archive, skipped]);
  const { result, failed } = useOddsState(next ? { kind: "batch" as const, input: next.inputs } : null);
  const callback = useRef(onEquities);
  callback.current = onEquities;

  useEffect(() => {
    if (!next) return;
    const id = next.hand.id;
    const apply = (equities: readonly number[]) => {
      attempted.current.add(id);
      callback.current(id, equities.map(roundEquity));
    };
    if (result) {
      apply(result);
      return;
    }
    if (!failed) return;
    const timer = setTimeout(() => {
      try {
        apply(batchEquities(next.inputs));
      } catch {
        attempted.current.add(id);
        skip();
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [next, result, failed]);
}

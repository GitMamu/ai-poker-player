/**
 * Picks a fresh hand seed from the browser's secure random source.
 *
 * The poker engine never calls a random function itself: every deal is a pure function of the
 * seed it is given. Randomness lives here, at the edge, so each new hand differs while staying
 * reproducible, because the chosen seed is shown in the UI and stored in the hand history.
 */
export function randomSeed(): number {
  const [value] = globalThis.crypto.getRandomValues(new Uint32Array(1));
  return value!;
}

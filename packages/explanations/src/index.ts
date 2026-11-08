export type ExplanationDecision = Readonly<{
  action: string;
  probability?: number;
  alternatives?: Readonly<Record<string, number>>;
}>;

export type ExplanationInput = Readonly<{
  playerId: string;
  street: string;
  pot: number;
  toCall: number;
  decision: ExplanationDecision;
}>;

export type ExplanationAdapter = (input: ExplanationInput) => string;

export const templateExplanationAdapter: ExplanationAdapter = (input) => {
  const probability = input.decision.probability === undefined
    ? ""
    : ` The selected action had an estimated ${(input.decision.probability * 100).toFixed(0)}% probability.`;
  const amount = input.toCall > 0 ? ` with ${input.toCall} chips to call` : "";
  return `${input.playerId} chose ${input.decision.action} on the ${input.street} street with a ${input.pot}-chip pot${amount}.${probability}`;
};

export function explainDecision(
  input: ExplanationInput,
  adapter: ExplanationAdapter = templateExplanationAdapter
): string {
  if (!input.playerId || !input.street || input.pot < 0 || input.toCall < 0) {
    throw new Error("Explanation input contains invalid state values");
  }
  if (!input.decision.action) throw new Error("Explanation input requires an action");
  if (input.decision.probability !== undefined &&
      (input.decision.probability < 0 || input.decision.probability > 1)) {
    throw new Error("Decision probability must be between zero and one");
  }
  return adapter(input);
}

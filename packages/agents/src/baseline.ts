import { legalActions, mulberry32, type Action, type GameState } from "@ai-poker/poker-engine";

export type AgentInput = Readonly<{
  state: GameState;
  playerIndex: number;
  rngState: number;
}>;

export type AgentOutput = Readonly<{
  action: Action;
  rngState: number;
}>;

export type Agent = (input: AgentInput) => AgentOutput;

function chooseAction(actions: readonly Action[], index: number, rngState: number): AgentOutput {
  const action = actions[index];
  if (!action) throw new Error("Agent selected an unavailable action");
  const random = mulberry32(rngState);
  random();
  return { action, rngState: Math.floor(random() * 0x1_0000_0000) >>> 0 };
}

export const checkOrCallAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const preferred = actions.find((action) => action.type === "check") ??
    actions.find((action) => action.type === "call") ??
    actions[0];
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred)), rngState);
};

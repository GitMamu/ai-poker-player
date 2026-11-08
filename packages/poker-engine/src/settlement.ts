export type Contribution = Readonly<{
  amount: number;
  folded: boolean;
}>;

export type SidePot = Readonly<{
  amount: number;
  eligiblePlayers: readonly number[];
}>;

export type Settlement = Readonly<{
  pots: readonly SidePot[];
  payouts: readonly number[];
}>;

export function buildSidePots(contributions: readonly Contribution[]): readonly SidePot[] {
  if (contributions.length === 0) throw new Error("At least one contribution is required");
  let total = 0;
  for (const { amount } of contributions) {
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER - total) {
      throw new Error("Contributions and their total must be non-negative safe integers");
    }
    total += amount;
  }
  const levels = [...new Set(contributions.map(({ amount }) => amount).filter((amount) => amount > 0))].sort((a, b) => a - b);
  const pots: SidePot[] = [];
  let previousLevel = 0;
  for (const level of levels) {
    const participants = contributions
      .map((contribution, index) => (contribution.amount >= level ? index : -1))
      .filter((index) => index >= 0);
    const amount = (level - previousLevel) * participants.length;
    if (amount > 0) {
      pots.push({
        amount,
        eligiblePlayers: participants.filter((index) => !contributions[index].folded)
      });
    }
    previousLevel = level;
  }
  return pots;
}

function clockwiseOrder(playerCount: number, button: number): number[] {
  return Array.from({ length: playerCount }, (_, offset) => (button + offset) % playerCount);
}

export function settleSidePots(
  contributions: readonly Contribution[],
  winnersByPot: readonly (readonly number[])[],
  button: number
): Settlement {
  if (!Number.isInteger(button) || button < 0 || button >= contributions.length) {
    throw new Error("Button must identify a player");
  }
  const pots = buildSidePots(contributions);
  if (pots.length !== winnersByPot.length) throw new Error("Every side pot needs a winner list");
  const payouts = Array.from({ length: contributions.length }, () => 0);

  pots.forEach((pot, potIndex) => {
    const winners = [...new Set(winnersByPot[potIndex])];
    if (winners.some((winner) => !pot.eligiblePlayers.includes(winner))) {
      throw new Error(`Side pot ${potIndex} has an ineligible winner`);
    }
    if (winners.length === 0) throw new Error(`Side pot ${potIndex} has no eligible winner`);
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;
    for (const winner of winners) payouts[winner] += share;
    for (const player of clockwiseOrder(contributions.length, button)) {
      if (remainder === 0) break;
      if (winners.includes(player)) {
        payouts[player] += 1;
        remainder -= 1;
      }
    }
  });
  return { pots, payouts };
}

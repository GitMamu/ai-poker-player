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
export type OddChipRule = "left-of-button" | "button-inclusive";
export declare function buildSidePots(contributions: readonly Contribution[]): readonly SidePot[];
export declare function settleSidePots(contributions: readonly Contribution[], winnersByPot: readonly (readonly number[])[], button: number, oddChipRule?: OddChipRule): Settlement;

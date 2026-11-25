import { batchEquities, helperOdds, seatWinChances, type HelperInput, type HelperResult, type SeatOddsInput } from "./odds.js";

export type OddsRequest =
  | Readonly<{ id: number; kind: "seats"; input: SeatOddsInput }>
  | Readonly<{ id: number; kind: "helper"; input: HelperInput }>
  | Readonly<{ id: number; kind: "batch"; input: readonly HelperInput[] }>;

export type OddsResponse =
  | Readonly<{ id: number; kind: "seats"; result: number[] }>
  | Readonly<{ id: number; kind: "helper"; result: HelperResult }>
  | Readonly<{ id: number; kind: "batch"; result: number[] }>
  | Readonly<{ id: number; kind: "error"; message: string }>;

self.onmessage = (message: MessageEvent<OddsRequest>) => {
  const request = message.data;
  let response: OddsResponse;
  try {
    response = request.kind === "seats"
      ? { id: request.id, kind: "seats", result: seatWinChances(request.input) }
      : request.kind === "batch"
        ? { id: request.id, kind: "batch", result: batchEquities(request.input) }
        : { id: request.id, kind: "helper", result: helperOdds(request.input) };
  } catch (error) {
    response = { id: request.id, kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};

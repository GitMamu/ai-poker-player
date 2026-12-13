import { describe, expect, it } from "vitest";
import { generateGreedy, halfToFloat, lastRowArgmax, pastNameFor, type SessionLike, type TensorLike, type TensorType } from "./onnxDecoder";

class FakeTensor implements TensorLike {
  constructor(readonly type: TensorType, readonly data: BigInt64Array | Float32Array | Uint16Array, readonly dims: readonly number[]) {}
}

const VOCAB = 10;
type Feeds = Record<string, TensorLike>;

/** A pretend decoder: the next token is always the last input token plus one, and every cache records its step. */
function fakeSession(liquidStyle: boolean) {
  const calls: Feeds[] = [];
  const inputNames = liquidStyle
    ? ["input_ids", "attention_mask", "position_ids", "logits_to_keep", "past_conv.0", "past_key_values.1.key"]
    : ["input_ids", "attention_mask", "num_logits_to_keep", "past_conv.0", "past_key_values.1.key"];
  const session: SessionLike = {
    inputNames,
    outputNames: ["logits", "present_conv.0", "present.1.key"],
    inputMetadata: [
      ...inputNames.filter((name) => !name.startsWith("past")).map((name) => ({ name, isTensor: true, type: "int64", shape: [] })),
      { name: "past_conv.0", isTensor: true, type: "float16", shape: ["batch_size", 4, 3] },
      { name: "past_key_values.1.key", isTensor: true, type: "float32", shape: ["batch_size", 2, "past_sequence_length", 2] }
    ],
    async run(feeds) {
      calls.push(feeds);
      const ids = feeds.input_ids!.data as BigInt64Array;
      const logits = new Float32Array(VOCAB);
      logits[(Number(ids.at(-1)) + 1) % VOCAB] = 1;
      const step = calls.length;
      return {
        logits: new FakeTensor("float32", logits, [1, 1, VOCAB]),
        "present_conv.0": new FakeTensor("float16", new Uint16Array([step]), [1, 4, 3]),
        "present.1.key": new FakeTensor("float32", new Float32Array([step]), [1, 2, step, 2])
      };
    }
  };
  return { session, calls };
}

const numbers = (tensor: TensorLike | undefined) => Array.from(tensor!.data as BigInt64Array, Number);

describe("greedy generation on ONNX Runtime (roadmap 5.2)", () => {
  it("feeds Liquid AI's inputs: positions, logits to keep, and the caches of the step before", async () => {
    const { session, calls } = fakeSession(true);
    const seen: number[] = [];
    const out = await generateGreedy(session, FakeTensor, [1, 2, 3], { maxNewTokens: 10, stopIds: new Set([7]), prefillChunk: 2, onToken: (id) => seen.push(id) });
    expect(out).toEqual([4, 5, 6]);
    expect(seen).toEqual(out);
    // The prompt in two pieces (2 + 1 tokens), then one call per new token until the stop token.
    expect(calls.map((feeds) => numbers(feeds.input_ids))).toEqual([[1, 2], [3], [4], [5], [6]]);
    expect(calls.map((feeds) => numbers(feeds.position_ids))).toEqual([[0, 1], [2], [3], [4], [5]]);
    expect(calls.map((feeds) => feeds.attention_mask!.dims[1])).toEqual([2, 3, 4, 5, 6]);
    expect(calls.every((feeds) => numbers(feeds.logits_to_keep)[0] === 1)).toBe(true);
    // The first step starts from empty caches; each later step gets the caches the step before returned.
    expect(calls[0]!["past_conv.0"]!.dims).toEqual([1, 4, 3]);
    expect(calls[0]!["past_key_values.1.key"]!.dims).toEqual([1, 2, 0, 2]);
    expect(calls[0]!["past_conv.0"]!.type).toBe("float16");
    expect(calls.slice(1).map((feeds) => (feeds["past_conv.0"]!.data as Uint16Array)[0])).toEqual([1, 2, 3, 4]);
  });

  it("also drives the community graph, which has no positions and a scalar logits count", async () => {
    const { session, calls } = fakeSession(false);
    expect(await generateGreedy(session, FakeTensor, [5], { maxNewTokens: 2, stopIds: new Set() })).toEqual([6, 7]);
    expect(calls[0]!.position_ids).toBeUndefined();
    expect(calls[0]!.num_logits_to_keep!.dims).toEqual([]);
    expect(calls).toHaveLength(2); // the last token is not fed back, since nothing follows it
  });

  it("maps outputs to the caches they feed and reads the last row of the logits", () => {
    expect(pastNameFor("present_conv.13")).toBe("past_conv.13");
    expect(pastNameFor("present.22.value")).toBe("past_key_values.22.value");
    expect(pastNameFor("logits")).toBeNull();
    expect(lastRowArgmax(new FakeTensor("float32", new Float32Array([9, 0, 0, 0, 1, 0]), [1, 2, 3]))).toBe(1);
  });
});

describe("reading logits (review fixes)", () => {
  it("reads half-precision logits as numbers, so negative scores never win", () => {
    expect(halfToFloat(0x3c00)).toBe(1);
    expect(halfToFloat(0xbc00)).toBe(-1);
    expect(halfToFloat(0x0000)).toBe(0);
    // -1.0 has the larger bit pattern; read as numbers, +0.5 (0x3800) wins.
    expect(lastRowArgmax(new FakeTensor("float16", new Uint16Array([0xbc00, 0x3800, 0x0000]), [1, 1, 3]))).toBe(1);
  });

  it("refuses logits of a type it cannot read", () => {
    expect(() => lastRowArgmax(new FakeTensor("int64", new BigInt64Array(3), [1, 1, 3]))).toThrow(/not supported/);
  });
});

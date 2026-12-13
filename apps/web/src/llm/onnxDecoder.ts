// Greedy text generation straight on ONNX Runtime, for decoder graphs that Transformers.js cannot drive itself
// (roadmap 5.2). Liquid AI's own exporter (LiquidONNX) writes LFM3 graphs that also take `position_ids` and
// `logits_to_keep`, which Transformers.js does not send; this loop sends every input the graph declares.
// It needs only a session and a Tensor constructor, so it runs the same with onnxruntime-web (WebGPU in the
// browser) and onnxruntime-node (tests on the CPU).

export type TensorType = "float32" | "float16" | "int64";

/** The parts of an ONNX Runtime tensor this loop uses. */
export type TensorLike = {
  readonly type: string;
  readonly dims: readonly number[];
  readonly data: unknown;
  readonly location?: string;
  getData?(releaseData?: boolean): Promise<unknown>;
  dispose?(): void;
};

export type TensorConstructor = new (type: TensorType, data: BigInt64Array | Float32Array | Uint16Array, dims: readonly number[]) => TensorLike;

type InputMetadata = { readonly name: string; readonly isTensor: boolean; readonly type?: string; readonly shape?: readonly (number | string)[] };

/** The parts of an ONNX Runtime inference session this loop uses. */
export type SessionLike = {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  readonly inputMetadata: readonly InputMetadata[];
  run(feeds: Record<string, TensorLike>): Promise<Record<string, TensorLike>>;
};

export type GenerateOptions = Readonly<{
  maxNewTokens: number;
  /** Token ids that end the answer (end of turn, end of text). */
  stopIds: ReadonlySet<number>;
  /** The prompt is fed in pieces of at most this many tokens; Liquid AI advises 256 or fewer on WebGPU. */
  prefillChunk?: number;
  /** Called with each new token as soon as it is chosen. */
  onToken?: (id: number) => void;
}>;

/** The cache input a graph output feeds on the next step: present_conv.N → past_conv.N, present.N.key → past_key_values.N.key. */
export function pastNameFor(outputName: string): string | null {
  if (outputName.startsWith("present_conv.")) return `past_conv.${outputName.slice("present_conv.".length)}`;
  if (outputName.startsWith("present.")) return `past_key_values.${outputName.slice("present.".length)}`;
  return null;
}

/** An empty cache for one input: no past tokens yet, and a zero state for the convolution layers. */
function emptyCache(Tensor: TensorConstructor, meta: InputMetadata): TensorLike {
  if (!meta.shape || (meta.type !== "float16" && meta.type !== "float32")) {
    throw new Error(`cache input ${meta.name} has no tensor shape or a type this loop does not know`);
  }
  // One sequence at a time; any other named dimension counts past tokens, of which there are none yet.
  const dims = meta.shape.map((dim) => (typeof dim === "number" ? dim : /batch/i.test(dim) ? 1 : 0));
  const size = dims.reduce((product, dim) => product * dim, 1);
  return new Tensor(meta.type, meta.type === "float16" ? new Uint16Array(size) : new Float32Array(size), dims);
}

const int64 = (values: readonly number[]) => BigInt64Array.from(values, (value) => BigInt(value));

/** A 16-bit float (IEEE 754 half precision) as a number. */
export function halfToFloat(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 0x1f;
  const fraction = bits & 0x3ff;
  if (exponent === 0) return sign * 2 ** -14 * (fraction / 1024);
  if (exponent === 0x1f) return fraction ? Number.NaN : sign * Number.POSITIVE_INFINITY;
  return sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
}

/** The highest-scoring token in the last row of the logits (greedy decoding: the same input gives the same answer). */
export function lastRowArgmax(logits: TensorLike, values: unknown = logits.data): number {
  if (logits.type !== "float32" && logits.type !== "float16") throw new Error(`logits of type ${logits.type} are not supported`);
  const data = values as Float32Array | Uint16Array;
  const read = logits.type === "float16" ? (index: number) => halfToFloat(data[index]!) : (index: number) => data[index]!;
  const vocab = logits.dims.at(-1)!;
  const start = data.length - vocab;
  let best = 0;
  let bestScore = read(start);
  for (let index = 1; index < vocab; index += 1) {
    const score = read(start + index);
    if (score > bestScore) { best = index; bestScore = score; }
  }
  return best;
}

/**
 * Generates up to maxNewTokens tokens after the prompt, always taking the most likely token, and returns the new
 * token ids (without the stop token). Each step feeds the graph's own declared inputs: the tokens, the attention
 * mask over every token so far, their positions where the graph asks for them, how many logits to return, and the
 * caches from the step before.
 */
export async function generateGreedy(
  session: SessionLike,
  Tensor: TensorConstructor,
  promptIds: readonly number[],
  { maxNewTokens, stopIds, prefillChunk = 256, onToken }: GenerateOptions
): Promise<number[]> {
  if (promptIds.length === 0) throw new Error("the prompt is empty");
  const inputs = new Set(session.inputNames);
  // A logits count is a scalar in some graphs and a one-element list in others; the graph says which.
  const countDims = (name: string) => (session.inputMetadata.find((meta) => meta.name === name)?.shape?.length ? [1] : []);
  let caches: Record<string, TensorLike> = {};
  for (const meta of session.inputMetadata) {
    if (meta.name.startsWith("past_")) caches[meta.name] = emptyCache(Tensor, meta);
  }
  const output: number[] = [];
  let past = 0;

  const step = async (ids: readonly number[]): Promise<number> => {
    const feeds: Record<string, TensorLike> = { ...caches };
    feeds.input_ids = new Tensor("int64", int64(ids), [1, ids.length]);
    feeds.attention_mask = new Tensor("int64", new BigInt64Array(past + ids.length).fill(1n), [1, past + ids.length]);
    if (inputs.has("position_ids")) {
      feeds.position_ids = new Tensor("int64", int64(ids.map((_, index) => past + index)), [1, ids.length]);
    }
    for (const name of ["logits_to_keep", "num_logits_to_keep"]) {
      if (inputs.has(name)) feeds[name] = new Tensor("int64", int64([1]), countDims(name));
    }
    const results = await session.run(feeds);
    const next: Record<string, TensorLike> = {};
    for (const [name, tensor] of Object.entries(results)) {
      const pastName = pastNameFor(name);
      if (pastName && inputs.has(pastName)) next[pastName] = tensor;
      else if (name !== "logits" && tensor.location === "gpu-buffer") tensor.dispose?.(); // an output nothing reads
    }
    // Caches kept on the GPU are freed by hand; the ones read back to the CPU are left to the garbage collector.
    for (const tensor of Object.values(caches)) if (tensor.location === "gpu-buffer") tensor.dispose?.();
    caches = next;
    past += ids.length;
    // On WebGPU every output may stay on the GPU; only the logits are read back, to pick the next token.
    const logits = results.logits!;
    const values = logits.location === "gpu-buffer" ? await logits.getData!(true) : logits.data;
    const token = lastRowArgmax(logits, values);
    if (logits.location === "gpu-buffer") logits.dispose?.();
    return token;
  };

  try {
    let token = -1;
    for (let start = 0; start < promptIds.length; start += prefillChunk) {
      token = await step(promptIds.slice(start, start + prefillChunk));
    }
    while (output.length < maxNewTokens && !stopIds.has(token)) {
      output.push(token);
      onToken?.(token);
      if (output.length === maxNewTokens) break;
      token = await step([token]);
    }
  } finally {
    for (const tensor of Object.values(caches)) if (tensor.location === "gpu-buffer") tensor.dispose?.();
  }
  return output;
}

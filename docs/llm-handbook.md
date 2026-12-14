# Language-model handbook: fine-tune, export, run in the browser

How this project trains a small language model on poker and runs it in the player's
browser (roadmap Phase 5), written so the same steps work for another model. Part 1 is
the recipe for the model the project uses now, Liquid AI's **LFM3-1.7B**. Part 2 says
what changes for any other model. Part 3 covers data, settings and checks, and part 4
lists known problems and their fixes.

```mermaid
flowchart LR
    subgraph repo["This repository"]
        d["npm run llm:data<br/>chat examples"]
        n["ml/llm/finetune.py<br/>the notebook"]
    end
    subgraph kaggle["Kaggle (private)"]
        t["Unsloth LoRA<br/>train + merge"]
        x["Export<br/>ONNX + GGUF"]
    end
    subgraph web["Player's browser"]
        b["ONNX Runtime Web<br/>WebGPU"]
    end
    d --> t
    n --> t --> x
    x -- "Hugging Face" --> b
```

| File | What it is |
|---|---|
| `scripts/llm-data.ts` | Makes the training examples from the champion network's play (`npm run llm:data`) |
| `ml/llm/finetune.py` | The notebook: install, train, compare, merge, export, upload, record. One settings cell at the top |
| `ml/llm/finetune.ipynb` | The same notebook as `.ipynb`, built from `finetune.py`; opens on Kaggle and Colab |
| `ml/llm/kaggle_push.py` | Uploads the data and the notebook to Kaggle, private, and starts the run |
| `apps/web/src/llm/onnxDecoder.ts` | The browser's generation loop on ONNX Runtime Web |
| `apps/web/speed-test.html` | Loads a model in the browser and times one poker move |

---

## Part 1: the recipe for LFM3-1.7B

### Once: accounts and keys

1. **Kaggle:** an account with a verified phone number (needed for GPUs and internet
   in notebooks). Then sign the command line in: `kaggle auth login`. `kaggle quota`
   shows the GPU hours left this week.
2. **Hugging Face:** an access token of type *Fine-grained* with the *Write* preset.
   Store it in Kaggle, not in the repository: open any notebook, **Add-ons > Secrets >
   Add secret**, label `HF_TOKEN`. In the fine-tuning notebook, switch it on under the
   same menu. Without it the notebook still runs and keeps its results as Kaggle
   output.

Keys live only in the platforms' secret stores and the Kaggle CLI's own folder; the
notebook never prints or saves them, and `gitleaks detect` runs before every commit.

### Each run

```bash
npm run llm:data -- --hands 2000 --out ml/llm/data/v0        # 1. training examples
python ml/llm/kaggle_push.py --data ml/llm/data/v0           # 2. upload data + notebook, start on a T4 GPU
kaggle kernels status <user>/poker-llm-finetune              # 3. follow it (or open the notebook on kaggle.com)
kaggle kernels output <user>/poker-llm-finetune -p runs/x    # 4. fetch run.json, loss.png, the ONNX and GGUF files
```

Change the training settings in the first cell of `ml/llm/finetune.py`, then push again.

**On your own NVIDIA GPU** (Linux, or Ubuntu under WSL2 on Windows) the same file runs as a
plain script: put the data in `data/`, then

```bash
uv venv --seed --python 3.12 .venv && . .venv/bin/activate && uv pip install unsloth
sudo apt install build-essential          # Triton compiles a small C module on first use
python finetune.py                        # writes output/ (results) and scratch/ (about 15 GB, deletable)
```

It needs about 12 GB of GPU memory with the default batch, 25 GB of RAM for the ONNX export
and 30 GB of disk. A Hugging Face key, if wanted, comes from the `HF_TOKEN` environment variable.
The notebook does, in order:

1. installs Unsloth (each Kaggle session starts on a fresh machine),
2. finds `train.jsonl` and `heldout.jsonl` among the inputs and records their sha256,
3. loads `LiquidAI/LFM3-1.7B` in 16 bits, at one pinned commit (`MODEL_REVISION`, the
   release Liquid AI's exporter was validated on), and puts a LoRA on every linear layer,
4. answers a few held-out positions **before** training,
5. trains, counting the loss on the answers only, and draws `loss.png`,
6. answers the same positions **after** training,
7. saves the LoRA alone and the merged 16-bit model,
8. exports GGUF with Unsloth and ONNX with Liquid AI's exporter (below),
9. uploads to Hugging Face, private by default, with the base model's licence,
10. writes `run.json`: every setting, the data's sha256, package versions, timings, losses and answers.

### Uploading by hand

When the notebook ran without a Hugging Face key (as on an own GPU), upload the exported
folder from any machine with the `hf` CLI. Always pass `--private`: `hf upload` on a
missing repository creates it, and **public** unless told otherwise.

```bash
hf auth login
hf upload <user>/ai-poker-player-lfm3-v1 <exported onnx folder> . --private
```

Before uploading, add the base model's `LICENSE` and a model card that says the model was
changed (the LFM Open License asks for both), and check `export_info.json`: it records the
local path of the merged model, which may contain a user name (the notebook leaves that
file out; an older export may still have it). Make the repository public
only when the game should load it.

### Why the export uses Liquid AI's exporter

Unsloth saves a LoRA, a merged 16-bit model or GGUF; it does not write ONNX. The
community ONNX files of LFM3 that the speed test first used were made with a tool that
is not public. Liquid AI's own exporter,
[LiquidONNX](https://github.com/Liquid4All/onnx-export) (pinned to one commit in the
notebook), builds LFM3 graphs from a local folder. Its graphs ask for two inputs
Transformers.js does not send (`position_ids`, `logits_to_keep`), so the browser runs
them with its own loop, `apps/web/src/llm/onnxDecoder.ts`, which sends every input a
graph declares. The tokenizer and chat template still come from Transformers.js. With
that loop Liquid AI's LFM3-1.7B ONNX answered a move in about 1.4 s on WebGPU (target 3 s).

LiquidONNX runs in its own environment inside the notebook (`uv sync`), because it pins
package versions that differ from Unsloth's.

### In the browser

- Import `onnxruntime-web/webgpu`, not the default `onnxruntime-web`: Liquid AI notes
  the default WebGPU backend cannot run their q4 and q4f16 graphs.
- Load `onnx/model_q4f16.onnx` with its `.onnx_data` file as external data.
- Feed the prompt in pieces of at most 256 tokens (Liquid AI's advice for WebGPU).
- Decode greedily: the same model and position then give the same move on the same device.
- Stop on the end-of-turn token (`<|im_end|>` for LFM models).
- Keep thinking off (`enable_thinking: false` in the chat template), as in training.

### In the game

The game (`App.tsx`, `src/llm/llmPlayer.ts` and `src/llm/llmMove.ts`) asks the model in a
worker, so the table never freezes. The question is the training prompt: `describeSeat`
with the hand's moves rebuilt from its events. Only the first line counts as the move, and
the game checks it; the rest is shown as the model's reason. The numbers in that reason are
the model's own estimates, learned in training, not computed: in a test hand it said 93%
where the table's odds showed 82% against the real cards.

From v2 (data version 2) the model has four jobs, each with its own system prompt in
`src/llm/tasks.ts`, which the data script (`scripts/llm-tasks-data.ts`) uses too, so training and
game ask in the same words:

- **Moves with table talk:** a third line "Says: ..." is shown at its seat and saved with the move
  (`llm` in the action event), so Replay shows it without the model. Talk that names a card or a
  made hand, or has a digit, is dropped (`cleanTalk`).
- **Explanations** (Settings, with the model loaded): a bot's move is retold from the numbers the
  bot recorded (`explainFacts`). The template is shown first and replaced only by an answer whose
  numbers are all in the question (`answerKeepsToNumbers`).
- **Ask the coach** (in the coach panel): the hand record (`coachLine`) and the question go to the
  model, with the same number check; a failed answer is not shown.
- **Chat between hands:** the model knows only whether it won or lost the last hand and by how
  much, never anyone's cards; replies are one line and pass the same card filter.

`src/llm/llmText.ts` asks through any `ask` function, so the tests use a fake model.

To try a fresh export before it is on Hugging Face: build, copy the export's folder to
`apps/web/dist/local-models/latest/`, run `npx vite preview` and open
`http://localhost:4173/?llm=local-export`.

---

## Part 2: another model

Set `MODEL_ID` in the notebook's first cell. What then works:

| Step | Liquid AI models (LFM2, LFM2.5, LFM3) | Other models Unsloth supports (Llama, Qwen, Gemma, SmolLM, Phi and others) |
|---|---|---|
| LoRA training | Yes | Yes: the notebook finds the linear layers by itself |
| Answers before and after | Yes | Yes |
| Merge to 16 bits | Yes | Yes |
| GGUF export | Usually; recorded in `run.json` if it fails | Usually |
| ONNX export | Yes, LiquidONNX (`lfm2-export`, `lfm3-export`) | **Not in the notebook.** Use another exporter (below) |
| Browser runtime | Our loop on ONNX Runtime Web | Transformers.js directly, if the export has its usual inputs; otherwise our loop |

**ONNX for other models (not yet tried in this project):** Hugging Face's
[optimum-onnx](https://github.com/huggingface/optimum-onnx) (`optimum-cli export onnx
--model <merged folder> <out>`) covers common architectures; the onnxruntime-genai model
builder is another route. Check any export the same way: load it on the speed-test page,
or list its graph inputs (`onnx.load(path, load_external_data=False).graph.input`) and
compare with what the runtime sends.

**GGUF in the browser:** [wllama](https://github.com/ngxson/wllama) runs GGUF files with
llama.cpp compiled to WebAssembly. It needs no ONNX step but runs on the CPU, so it is
slower; the project keeps it as the fallback for browsers without WebGPU.

**Before choosing a model**, run the speed test on the size you would ship: in this
project a 3B model took 2.4 s a move and a 2 GB download, against about 1 s and 1 GB
for LFM3-1.7B.

---

## Part 3: data, settings and checks

### Data format

JSON Lines, one chat per line, in the shape most fine-tuning tools read:

```json
{"messages": [
  {"role": "system", "content": "You are a poker player. ..."},
  {"role": "user", "content": "You are player 2 ... Legal moves: fold, call 2, raise 4. ..."},
  {"role": "assistant", "content": "Call 1\nI have no pair yet and win about 42% against a random hand, more than the 25% a call needs."}
]}
```

- The **user text is exactly what the game will send** (`describeSeat` in
  `apps/web/src/speedTest/prompt.ts`): only what that seat may see, never another
  player's cards.
- The **answer starts with the move** on its own line, the way the game reads it.
- **Moves use players' words:** an opening bet is "bet", a bet into a bet is "raise", in
  the legal-move list, the history and the answer alike.
- **The reason must agree with the move.** Version 1 reasons with the Thinker's numbers:
  the hand made so far, its simulated chance to win against one random hand and the pot
  odds a call needs. When those numbers point to another move (a fold that could call, a
  call that should fold, a value bet with a weak hand, a check with a strong one), the
  example keeps its move but gets version 0's sentence instead: the price of a call and
  the network's own preference, which cannot contradict. A reason that argues against
  its own move teaches nonsense (see roadmap 4.5).
- **Opponents rotate** by hand (itself, the Thinker, the evolved rule bot, the Calculator
  and two simple styles), and the champion sits in both seats against each, so the data
  covers many kinds of positions. Only the champion's decisions become examples.
- **Whole hands go to one file:** every fifth hand is held out, so no position is in both.
- `info.json` records the model and its sha256, the seed, the opponents, the counts of
  moves and of each kind of reason, and the sha256 of both files.

### Settings

The notebook's defaults follow the Unsloth documentation's starting points:

| Setting | Default | When to change |
|---|---|---|
| `LORA_R` / `LORA_ALPHA` | 16 / 16 | Higher rank learns more but overfits sooner; alpha = rank or 2 x rank |
| `LEARNING_RATE` | 2e-4 | Lower (1e-4, 5e-5) if the loss jumps around or falls to near 0 |
| `MAX_STEPS` / `EPOCHS` | 30 / 1 | 30 steps is a pipeline test; real runs train 1 to 3 epochs |
| `BATCH_SIZE` x `GRAD_ACCUM` | 2 x 8 = 16 | Keep the product near 16; lower the batch if the GPU runs out of memory |
| `LORA_DROPOUT` | 0 | 0.05 to 0.1 if the held-out loss rises while the training loss falls |
| `SEED` | 3407 | Keep it fixed so a run can be repeated |

The loss counts **only the answer**, not the prompt, so the model learns to answer
rather than to repeat positions.

### Checks

1. **Loss:** the training loss should fall; the held-out loss should fall and then level
   off. A training loss near 0 while the held-out loss rises means overfitting.
2. **Answers before and after:** `run.json` counts legal moves and agreement with the
   teacher on held-out positions. Training should raise both.
3. **Browser:** the exported file must load on `/speed-test.html` and answer a move under 3 s.
4. **Playing strength (planned, the LLM gate):** the 4-bit model plays the bots in the
   TypeScript engine on recorded seeds, and its 16-bit version is measured on the same
   positions to show what shrinking costs. A low loss alone does not prove a strong player.

---

## Part 4: problems and fixes

| Symptom | Cause | Fix |
|---|---|---|
| `Missing the following inputs: logits_to_keep` | Transformers.js does not send an input the graph has | Run the graph with `onnxDecoder.ts` |
| The answer starts with a long reasoning text | Thinking mode is on | `enable_thinking: false` in training and in the browser |
| Answers never stop | The loop does not stop on the end-of-turn token | Add the model's end-of-turn id (`<|im_end|>`) to the stop list |
| `contains custom code which must be executed` | The model ships its own Python code (LFM3 does: `modeling_lfm3.py`) | `TRUST_REMOTE_CODE = True`, only for a source you trust, with `MODEL_REVISION` pinned to one commit so the code cannot change under a run |
| `No train.jsonl found` on Kaggle | The data input is missing or still being processed | Check `kaggle datasets status`, then run again |
| Out of GPU memory | Long examples or a big batch | Lower `BATCH_SIZE` (keep the product with `GRAD_ACCUM`), or `MAX_SEQ_LEN` |
| `The prompt tokenizes differently...` | The tokenizer merges tokens across the prompt's end | Make sure the chat template's generation prompt ends with a newline or special token |
| GGUF export fails | llama.cpp does not support the architecture yet | Recorded in `run.json`; the ONNX export still runs |
| The q4f16 session will not start on WebGPU | The default `onnxruntime-web` import | Import `onnxruntime-web/webgpu` |
| `unexpected keyword argument 'warmup_ratio'` | Newer `transformers` dropped the setting | `WARMUP_STEPS` (already in the notebook) |
| `Failed to find C compiler` (own machine) | Unsloth's GPU kernels (Triton) compile a small C module once | Install a compiler: `sudo apt install build-essential` |
| `No space left on device` or "Not enough disk space to convert to GGUF" (own machine) | Big intermediate files in a small `/tmp` | The notebook puts them in `scratch/` beside `output/` on your own machine |
| The ONNX export stops with exit status 137 | Out of RAM: the exporter needs about 20 GB for a 1.7B model | Give the machine more memory or swap; under WSL2, `memory=` and `swap=` in `.wslconfig`, then `wsl --shutdown` |

---

## Record: runs of this project

| Date | Model | Data | Steps | Loss (first to last) | Held-out legal / same move, before to after | Export | Browser |
|---|---|---|---|---|---|---|---|
| 2026-12-14 | LFM3-1.7B | v1, 3,000 hands (9,595 train, 2,552 held out) | 600, one pass (13 min on an RTX 4070 Ti) | 2.96 to 0.11 (held out 0.157 at step 100 to 0.114) | 100/100 legal both times, 19 to 90 same move | ONNX q4f16 1.38 GB, GGUF q4_k_m | Gate passed: 2,204 decisions, 100% legal, 81 to 83% same as teacher, 0.46 s a decision |
| 2026-12-14 | LFM3-1.7B | v0, 60 hands (274 train, 87 held out) | 30 (97 s on an RTX 4070 Ti) | 3.13 to 0.11 (held out 0.11) | 8/8 legal, 2/8 same move, to 8/8 legal, 5/8 same move | ONNX q4f16 1.4 GB, GGUF q4_k_m | WebGPU: 1.70 s a move, 27.7 tokens/s, 3 of 3 legal, in the trained format |

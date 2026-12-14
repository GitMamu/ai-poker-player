# %% [markdown]
# # Fine-tune a language model with LoRA, then export it for the browser
#
# One notebook for the whole training side of roadmap Phase 5 (see `docs/llm-handbook.md`):
#
# 1. installs Unsloth and loads the base model in 16 bits,
# 2. trains a LoRA on chat examples (`train.jsonl`, with `heldout.jsonl` held back to measure),
# 3. compares the model's answers on held-out positions before and after training,
# 4. merges the LoRA into the full model,
# 5. exports it as **ONNX** for the browser (Liquid AI models, with Liquid AI's exporter) and as **GGUF** (the backup),
# 6. uploads the results to Hugging Face when an `HF_TOKEN` secret is attached, private by default,
# 7. writes `run.json` with every setting, version, timing and result.
#
# It runs on Kaggle (main) and Colab (backup) unchanged. Keys are read from the platform's secret store and never
# printed or saved. Change `MODEL_ID` to train another model: everything but the ONNX export works for any model
# Unsloth supports.

# %% Settings: the only cell to change
MODEL_ID = "LiquidAI/LFM3-1.7B"     # the base model on Hugging Face, full 16-bit weights
# The exact version of the base model. LFM3 ships its own model code (modeling_lfm3.py), which must run to load it;
# pinning the commit means that code cannot change under a run. 40ebe0a is the release Liquid AI's exporter was
# validated on (later commits change only the README). None takes the newest version.
MODEL_REVISION = "40ebe0aa6662c9d40389c2f5d565b6a2c6aebacd"
TRUST_REMOTE_CODE = True             # only for a model whose code you trust, here Liquid AI's own repository
RUN_NAME = "poker-lfm3-pipeline-test"  # names the output folders and the Hugging Face repositories
DATA_DIR = None                      # folder with train.jsonl (and heldout.jsonl); None finds it under the inputs

MAX_STEPS = 30          # optimizer steps; 0 trains EPOCHS whole passes over the data instead
UNSLOTH_VERSION = "2026.12.8"  # the release this notebook was last run with; raise it on purpose, not by accident
WARMUP_STEPS = 5        # steps of rising learning rate at the start (newer transformers dropped warmup_ratio)
EPOCHS = 1
LORA_R = 16             # LoRA rank
LORA_ALPHA = 16         # LoRA scale; alpha = rank is the Unsloth docs' baseline
LORA_DROPOUT = 0.0
LEARNING_RATE = 2e-4
BATCH_SIZE = 2
GRAD_ACCUM = 8          # effective batch = BATCH_SIZE x GRAD_ACCUM = 16
MAX_SEQ_LEN = 1024
SEED = 3407
TEMPLATE_KWARGS = {"enable_thinking": False}  # chat-template options; thinking off, as the game runs the model

EXPORT_ONNX = "auto"    # "auto": only for model families Liquid AI's exporter supports; True or False to force
ONNX_PRECISION = "q4f16"  # 4-bit weights, 16-bit activations: the file the browser loads on WebGPU
EXPORT_GGUF = True
GGUF_QUANT = "q4_k_m"
UPLOAD_TO_HF = True     # only when an HF_TOKEN secret is attached
HF_PRIVATE = True
EVAL_EXAMPLES = 8       # held-out positions answered before and after training, spread over the whole file
EVAL_LOSS_EXAMPLES = 400  # held-out examples the loss is measured on during training (all of them is slow)
EVAL_EVERY = 10         # steps between those measurements
LIQUIDONNX_COMMIT = "26857c2e4d12381c6c630e7f7daf00bb3589f721"  # Liquid4All/onnx-export, pinned

# %% Platform, folders and secrets
import glob
import hashlib
import json
import os
import pathlib
import platform
import re
import shutil
import subprocess
import sys
import time

ON_KAGGLE = os.path.isdir("/kaggle/working")
ON_COLAB = "google.colab" in sys.modules
WORK = pathlib.Path("/kaggle/working" if ON_KAGGLE else "/content/output" if ON_COLAB else "output").resolve()
# Big intermediate files (about 15 GB), not kept as output. On Kaggle and Colab /tmp is large; on your own machine
# /tmp is often small, so they go beside the output folder instead.
SCRATCH = pathlib.Path("/tmp/llm-run") if ON_KAGGLE or ON_COLAB else WORK.parent / "scratch"
for folder in (WORK, SCRATCH):
    folder.mkdir(parents=True, exist_ok=True)


def secret(name):
    """A key from the platform's secret store (Kaggle Secrets, Colab Secrets) or the environment, else None."""
    try:
        if ON_KAGGLE:
            from kaggle_secrets import UserSecretsClient
            return UserSecretsClient().get_secret(name)
        if ON_COLAB:
            from google.colab import userdata
            return userdata.get(name)
    except Exception:
        return None
    return os.environ.get(name)


def sh(command, cwd=None):
    print("$", command, flush=True)
    subprocess.run(command, shell=True, check=True, cwd=cwd)


HF_TOKEN = secret("HF_TOKEN")
RUN = {"model": MODEL_ID, "run": RUN_NAME, "started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
       "platform": "kaggle" if ON_KAGGLE else "colab" if ON_COLAB else "local", "steps": {}}
print(f"Platform: {RUN['platform']}. Output: {WORK}. Hugging Face key: {'found' if HF_TOKEN else 'not attached'}.")
clock = {"start": time.time()}


def finished(step, **details):
    RUN["steps"][step] = {"seconds": round(time.time() - clock.pop(step, time.time()), 1), **details}
    (WORK / "run.json").write_text(json.dumps(RUN, indent=2))


# %% Install Unsloth (every session starts on a fresh machine)
clock["install"] = time.time()
sh(f"pip install -q unsloth=={UNSLOTH_VERSION}")
finished("install")

# %% Load the data
clock["data"] = time.time()
if DATA_DIR:
    data_dir = pathlib.Path(DATA_DIR)
else:
    found = sorted(glob.glob("/kaggle/input/**/train.jsonl", recursive=True)) + sorted(glob.glob("data/**/train.jsonl", recursive=True))
    if not found:
        raise SystemExit("No train.jsonl found: attach the data as a Kaggle input or set DATA_DIR.")
    data_dir = pathlib.Path(found[0]).parent
read = lambda path: [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
train_rows = read(data_dir / "train.jsonl")
heldout_rows = read(data_dir / "heldout.jsonl") if (data_dir / "heldout.jsonl").exists() else []
for row in train_rows + heldout_rows:
    roles = [message["role"] for message in row["messages"]]
    if roles[-1] != "assistant" or "user" not in roles:
        raise SystemExit("Every example must be a chat that ends with the assistant's answer.")
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
finished("data", folder=str(data_dir), train=len(train_rows), heldOut=len(heldout_rows),
         sha256={name: sha(data_dir / name) for name in ("train.jsonl", "heldout.jsonl") if (data_dir / name).exists()})
print(f"{len(train_rows)} training and {len(heldout_rows)} held-out examples from {data_dir}")

# %% Load the base model in 16 bits and add the LoRA
clock["load"] = time.time()
import torch
from unsloth import FastLanguageModel

model, tokenizer = FastLanguageModel.from_pretrained(MODEL_ID, max_seq_length=MAX_SEQ_LEN, load_in_4bit=False, dtype=None,
                                                     revision=MODEL_REVISION, trust_remote_code=TRUST_REMOTE_CODE)
tok = getattr(tokenizer, "tokenizer", tokenizer)  # some models load a processor around the tokenizer
# Every linear layer of the language model gets a LoRA, whatever the architecture names them.
targets = sorted({name.split(".")[-1] for name, module in model.named_modules()
                  if isinstance(module, torch.nn.Linear) and "lm_head" not in name})
model = FastLanguageModel.get_peft_model(model, r=LORA_R, lora_alpha=LORA_ALPHA, lora_dropout=LORA_DROPOUT,
                                         target_modules=targets, bias="none", use_gradient_checkpointing="unsloth",
                                         random_state=SEED)
END_OF_TURN = tok.eos_token
finished("load", targetModules=targets, endOfTurn=END_OF_TURN, gpu=torch.cuda.get_device_name(0) if torch.cuda.is_available() else None)
print("LoRA on:", targets, "| end of turn:", repr(END_OF_TURN))

# %% Turn the chats into token ids; the loss counts only the answer
def prompt_text(messages):
    return tok.apply_chat_template(messages[:-1], add_generation_prompt=True, tokenize=False, **TEMPLATE_KWARGS)


def encode(row):
    prompt = prompt_text(row["messages"])
    prompt_ids = tok(prompt, add_special_tokens=False)["input_ids"]
    full_ids = tok(prompt + row["messages"][-1]["content"] + END_OF_TURN, add_special_tokens=False)["input_ids"]
    if full_ids[:len(prompt_ids)] != prompt_ids:
        raise SystemExit("The prompt tokenizes differently on its own and inside the full example.")
    full_ids = full_ids[:MAX_SEQ_LEN]
    labels = [-100] * len(prompt_ids) + full_ids[len(prompt_ids):]
    return {"input_ids": full_ids, "attention_mask": [1] * len(full_ids), "labels": labels[:len(full_ids)]}


train_set = [encode(row) for row in train_rows]
spread = lambda rows, count: rows[::max(1, len(rows) // count)][:count] if count > 0 else []  # evenly over the file
eval_set = [encode(row) for row in spread(heldout_rows, EVAL_LOSS_EXAMPLES)]
print("Longest example:", max(len(row["input_ids"]) for row in train_set), "tokens")
print("First prompt as the model sees it:\n" + prompt_text(train_rows[0]["messages"]))

# %% Answer held-out positions (before training)
LEGAL = re.compile(r"Legal moves: (.*)\.")


def first_word(text):
    match = re.match(r"\s*([A-Za-z]+)", text)
    return match.group(1).lower() if match else ""


def is_move(row):
    """A move example: its question lists the legal moves. Data version 2 also has chat, explanation and coach examples."""
    return "Legal moves:" in row["messages"][-2]["content"]


def answer_all(rows):
    FastLanguageModel.for_inference(model)
    results = []
    for row in spread([row for row in rows if is_move(row)], EVAL_EXAMPLES):
        ids = tok(prompt_text(row["messages"]), add_special_tokens=False, return_tensors="pt").to(model.device)
        out = model.generate(**ids, max_new_tokens=64, do_sample=False)
        text = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        legal_line = LEGAL.search(row["messages"][-2]["content"])
        # Bet and raise are one move (the engine's raise), read the way the game's parseMove reads them.
        move = lambda word: "raise" if word == "bet" else word
        legal = {move(first_word(item)) for item in legal_line.group(1).split(",")} if legal_line else set()
        word, expected = move(first_word(text)), move(first_word(row["messages"][-1]["content"]))
        results.append({"answer": text, "legal": word in legal, "sameMove": word == expected})
    FastLanguageModel.for_training(model)
    return {"examples": len(results), "legal": sum(r["legal"] for r in results),
            "sameMoveAsTeacher": sum(r["sameMove"] for r in results), "answers": [r["answer"] for r in results[:3]]}


clock["before"] = time.time()
before = answer_all(heldout_rows) if heldout_rows else None
finished("before", **(before or {}))
print("Before training:", json.dumps(before, indent=1))

# %% Train
clock["train"] = time.time()
from transformers import DataCollatorForSeq2Seq, Trainer, TrainingArguments

bf16 = torch.cuda.is_available() and torch.cuda.is_bf16_supported()
args = TrainingArguments(
    output_dir=str(SCRATCH / "checkpoints"), per_device_train_batch_size=BATCH_SIZE,
    gradient_accumulation_steps=GRAD_ACCUM, max_steps=MAX_STEPS if MAX_STEPS else -1, num_train_epochs=EPOCHS,
    learning_rate=LEARNING_RATE, warmup_steps=WARMUP_STEPS, lr_scheduler_type="linear", weight_decay=0.01,
    optim="adamw_8bit", logging_steps=1, eval_strategy="steps" if eval_set else "no", eval_steps=EVAL_EVERY,
    per_device_eval_batch_size=BATCH_SIZE, save_strategy="no", seed=SEED, bf16=bf16, fp16=not bf16, report_to="none")
trainer = Trainer(model=model, args=args, train_dataset=train_set, eval_dataset=eval_set or None,
                  data_collator=DataCollatorForSeq2Seq(tok, padding=True, label_pad_token_id=-100))
result = trainer.train()
history = trainer.state.log_history
losses = [(h["step"], h["loss"]) for h in history if "loss" in h]
eval_losses = [(h["step"], h["eval_loss"]) for h in history if "eval_loss" in h]
finished("train", steps=result.global_step, firstLoss=losses[0][1] if losses else None,
         lastLoss=losses[-1][1] if losses else None, evalLoss=eval_losses[-1][1] if eval_losses else None)
try:
    import matplotlib.pyplot as plt
    plt.plot(*zip(*losses), label="training loss")
    if eval_losses:
        plt.plot(*zip(*eval_losses), "o-", label="held-out loss")
    plt.xlabel("step"); plt.ylabel("loss"); plt.legend(); plt.title(RUN_NAME)
    plt.savefig(WORK / "loss.png", dpi=120); plt.show()
except Exception as error:
    print("No loss chart:", error)

# %% Answer the same held-out positions (after training)
clock["after"] = time.time()
after = answer_all(heldout_rows) if heldout_rows else None
finished("after", **(after or {}))
print("After training:", json.dumps(after, indent=1))

# %% The other jobs (data version 2): does each answer use only numbers its question has?
NUMBER = re.compile(r"\d+(?:\.\d+)?")
TASKS = {"chatting": "chat", "explain": "explain", "coach": "coach"}  # a word of each job's system prompt


def answer_tasks(rows, per_task=20):
    FastLanguageModel.for_inference(model)
    groups = {}
    for row in rows:
        if is_move(row):
            continue
        name = next((task for word, task in TASKS.items() if word in row["messages"][0]["content"]), "other")
        groups.setdefault(name, []).append(row)
    report = {}
    for name, group in groups.items():
        kept, answers = 0, []
        for row in spread(group, per_task):
            ids = tok(prompt_text(row["messages"]), add_special_tokens=False, return_tensors="pt").to(model.device)
            out = model.generate(**ids, max_new_tokens=160, do_sample=False)
            text = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
            allowed = {float(x) for x in NUMBER.findall("\n".join(m["content"] for m in row["messages"][:-1]))}
            kept += all(float(x) in allowed for x in NUMBER.findall(text))
            answers.append(text)
        report[name] = {"examples": len(answers), "keepsToNumbers": kept, "answers": answers[:3]}
    FastLanguageModel.for_training(model)
    return report


clock["tasks"] = time.time()
tasks = answer_tasks(heldout_rows) if heldout_rows else {}
finished("tasks", **tasks)
print("Other jobs:", json.dumps(tasks, indent=1))

# %% Save the LoRA alone, and the full model with the LoRA merged in (16 bits)
clock["merge"] = time.time()
ADAPTER, MERGED = WORK / "lora", SCRATCH / RUN_NAME
model.save_pretrained(str(ADAPTER)); tok.save_pretrained(str(ADAPTER))
model.save_pretrained_merged(str(MERGED), tokenizer, save_method="merged_16bit")
config = json.loads((MERGED / "config.json").read_text())
if config.pop("quantization_config", None) is not None:  # exporters expect plain 16-bit weights
    (MERGED / "config.json").write_text(json.dumps(config, indent=2))
finished("merge", modelType=config.get("model_type"))

# %% Export GGUF (backup format; Unsloth does it directly)
gguf = {"done": False}
if EXPORT_GGUF:
    clock["gguf"] = time.time()
    try:
        model.save_pretrained_gguf(str(SCRATCH / "gguf"), tokenizer, quantization_method=GGUF_QUANT)
        files = sorted(glob.glob(str(SCRATCH / "**/*.gguf"), recursive=True))
        (WORK / "gguf").mkdir(exist_ok=True)
        for path in files:
            shutil.copy(path, WORK / "gguf")
        gguf = {"done": bool(files), "files": [pathlib.Path(p).name for p in files]}
    except Exception as error:  # a model llama.cpp cannot convert yet must not stop the ONNX export
        gguf = {"done": False, "error": str(error)[:500]}
    finished("gguf", **gguf)
print("GGUF:", gguf)

# %% Export ONNX for the browser (Liquid AI's exporter, LiquidONNX)
del trainer, model
torch.cuda.empty_cache()
EXPORTERS = {"lfm3": "lfm3-export", "lfm2": "lfm2-export"}  # the text-model families LiquidONNX builds
family = config.get("model_type")
onnx = {"done": False}
if EXPORT_ONNX is True or (EXPORT_ONNX == "auto" and family in EXPORTERS):
    clock["onnx"] = time.time()
    exporter = SCRATCH / "onnx-export"
    if not exporter.exists():
        sh(f"git clone -q https://github.com/Liquid4All/onnx-export.git {exporter}")
        sh(f"git checkout -q {LIQUIDONNX_COMMIT}", cwd=exporter)
    sh("pip install -q uv")
    sh("uv sync --no-dev", cwd=exporter)  # its own environment, apart from Unsloth's package versions
    sh(f"uv run --no-dev {EXPORTERS[family]} {MERGED} --precision {ONNX_PRECISION}", cwd=exporter)
    folders = sorted((exporter / "exports").glob("*-ONNX"), key=lambda p: p.stat().st_mtime)
    if not folders:
        raise SystemExit("The exporter wrote no folder.")
    source, target = folders[-1], WORK / "onnx"
    (target / "onnx").mkdir(parents=True, exist_ok=True)
    for path in source.iterdir():  # the configs and tokenizer, but only the chosen precision's graph
        # export_info.json records this machine's paths (a user name, say), so it stays out of what is uploaded.
        if path.is_file() and path.name != "export_info.json":
            shutil.copy(path, target)
    for path in (source / "onnx").glob(f"model_{ONNX_PRECISION}.onnx*"):
        shutil.copy(path, target / "onnx")
    onnx = {"done": True, "family": family, "precision": ONNX_PRECISION,
            "megabytes": round(sum(p.stat().st_size for p in (target / "onnx").iterdir()) / 1e6)}
    finished("onnx", **onnx)
else:
    print(f"No ONNX export for model type {family!r}; see docs/llm-handbook.md for other exporters.")
print("ONNX:", onnx)

# %% Upload to Hugging Face (private by default), with the base model's licence
uploads = {}
if UPLOAD_TO_HF and HF_TOKEN:
    clock["upload"] = time.time()
    from huggingface_hub import HfApi, hf_hub_download

    api = HfApi(token=HF_TOKEN)
    user = api.whoami()["name"]
    card = (f"---\nbase_model: {MODEL_ID}\nlicense: other\n---\n\n# {RUN_NAME}\n\nFine-tuned from [{MODEL_ID}]"
            f"(https://huggingface.co/{MODEL_ID}) with LoRA (rank {LORA_R}, alpha {LORA_ALPHA}, {result.global_step} steps, "
            f"seed {SEED}). The base model's licence applies; see LICENSE.\n")
    try:
        licence = hf_hub_download(MODEL_ID, "LICENSE", token=HF_TOKEN)
    except Exception:
        licence = None
    for kind, folder in (("onnx", WORK / "onnx"), ("gguf", WORK / "gguf"), ("lora", ADAPTER)):
        if not folder.exists() or not any(folder.iterdir()):
            continue
        (folder / "README.md").write_text(card)
        if licence:
            shutil.copy(licence, folder / "LICENSE")
        repo = f"{user}/{RUN_NAME}-{kind}"
        api.create_repo(repo, private=HF_PRIVATE, exist_ok=True)
        api.upload_folder(repo_id=repo, folder_path=str(folder))
        uploads[kind] = repo
    finished("upload", repositories=uploads, private=HF_PRIVATE)
else:
    print("Not uploaded: attach the HF_TOKEN secret (Add-ons > Secrets) to upload. The files are in the output.")

# %% Record the run
import importlib.metadata as metadata

RUN["settings"] = {name: value for name, value in globals().items()
                   if name.isupper() and name not in ("HF_TOKEN", "RUN", "WORK", "SCRATCH", "LEGAL", "EXPORTERS", "END_OF_TURN", "ADAPTER", "MERGED")
                   and isinstance(value, (str, int, float, bool, type(None), dict))}
RUN["versions"] = {name: metadata.version(name) for name in ("unsloth", "torch", "transformers", "peft")}
RUN["versions"]["python"] = platform.python_version()
RUN["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
(WORK / "run.json").write_text(json.dumps(RUN, indent=2))
print(json.dumps(RUN, indent=1))

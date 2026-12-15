"""One training step of the language model's self-play loop (ml/llm/loop.py): from the champion to a candidate.

1. **Supervised.** A fresh LoRA on the champion's merged 16-bit weights learns the cycle's labelled decisions (the
   better move, a reason from the computed numbers, a line of table talk) together with --replay-examples
   explanation, coach and chat examples from --replay, so the other jobs are kept. Loss on the answers only.
2. **Reward training (GRPO), optional (--grpo-steps).** The model answers each position several times; an answer
   earns the computed value of the move it picks, measured against the best move (0 for the best, down to -1),
   -1 for no legal move, and a small bonus for the three-line answer shape with clean table talk. The values come
   from the labels, so the reward costs nothing to compute and cannot be gamed by wording.
3. The LoRA is merged into a full 16-bit model in --out, which the loop's arena then measures.

Settings follow ml/llm/finetune.py (rank 16, effective batch 16, loss on answers only), with a lower learning
rate because it starts from an already tuned model. --record gets a JSON summary.
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
import time
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from poker_ml.llm_prompt import TALK_PREFIX  # noqa: E402

LEGAL = re.compile(r"Legal moves: (.*)\.")
TEMPLATE = {"enable_thinking": False}


def kind_of(word: str) -> str:
    word = word.lower()
    return "raise" if word in ("bet", "raise") else word


def answer_move(text: str, prompt: str) -> str | None:
    """The move type an answer picks, read like the game's parseMove, if it is legal in the prompt."""
    line = LEGAL.search(prompt)
    legal = {kind_of(item.strip().split(" ")[0]) for item in line.group(1).split(",")} if line else set()
    first = text.strip().split("\n")[0].lower()
    match = re.search(r"\b(fold(?:s|ing)?|check(?:s|ing)?|call(?:s|ing)?|rais(?:e|es|ing)|bet(?:s|ting)?)\b", first)
    if not match:
        return None
    word = match.group(1)
    kind = "raise" if word.startswith(("bet", "rais")) else re.sub(r"(s|ing)$", "", word)
    return kind if kind in legal else None


def move_reward(text: str, prompt: str, values: dict) -> float:
    kind = answer_move(text, prompt)
    if kind is None or kind not in values:
        return -1.0
    best, worst = max(values.values()), min(values.values())
    spread = max(best - worst, 1.0)
    return max(-1.0, (values[kind] - best) / spread)


def shape_reward(text: str) -> float:
    lines = [line for line in text.strip().split("\n") if line.strip()]
    ok = len(lines) == 3 and lines[2].startswith(TALK_PREFIX) and len(lines[1]) > 10
    if ok and re.search(r"\d|\b(aces?|kings?|queens?|jacks?|pairs?|flush|straight)\b", lines[2][len(TALK_PREFIX):], re.I):
        ok = False
    return 0.2 if ok else 0.0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", required=True)
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--replay", type=Path, required=True)
    parser.add_argument("--replay-examples", type=int, default=6000)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--record", type=Path, required=True)
    parser.add_argument("--learning-rate", type=float, default=1e-4)
    parser.add_argument("--epochs", type=float, default=1.0)
    parser.add_argument("--grpo-steps", type=int, default=0)
    parser.add_argument("--warmup-steps", type=int, default=20)
    parser.add_argument("--seed", type=int, default=3407)
    args = parser.parse_args()
    record = {"base": args.base, "started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

    labels = [json.loads(line) for line in args.labels.read_text().splitlines() if line.strip()]
    others = [json.loads(line) for line in (args.replay / "train.jsonl").read_text().splitlines() if line.strip()]
    others = [row for row in others if "Legal moves:" not in row["messages"][-2]["content"]]
    rng = random.Random(args.seed)
    rng.shuffle(others)
    rows = [{"messages": e["messages"]} for e in labels] + others[:args.replay_examples]
    rng.shuffle(rows)
    record["examples"] = {"labels": len(labels), "replay": min(len(others), args.replay_examples)}

    import torch
    from unsloth import FastLanguageModel

    model, tokenizer = FastLanguageModel.from_pretrained(args.base, max_seq_length=1024, load_in_4bit=False, dtype=None,
                                                         trust_remote_code=True)
    tok = getattr(tokenizer, "tokenizer", tokenizer)
    targets = sorted({name.split(".")[-1] for name, module in model.named_modules()
                      if isinstance(module, torch.nn.Linear) and "lm_head" not in name})
    model = FastLanguageModel.get_peft_model(model, r=16, lora_alpha=16, lora_dropout=0.0, target_modules=targets,
                                             bias="none", use_gradient_checkpointing="unsloth", random_state=args.seed)
    end = tok.eos_token

    def encode(row):
        prompt = tok.apply_chat_template(row["messages"][:-1], add_generation_prompt=True, tokenize=False, **TEMPLATE)
        prompt_ids = tok(prompt, add_special_tokens=False)["input_ids"]
        full = tok(prompt + row["messages"][-1]["content"] + end, add_special_tokens=False)["input_ids"][:1024]
        labels_ = ([-100] * len(prompt_ids) + full[len(prompt_ids):])[:len(full)]
        return {"input_ids": full, "attention_mask": [1] * len(full), "labels": labels_}

    from transformers import DataCollatorForSeq2Seq, Trainer, TrainingArguments

    bf16 = torch.cuda.is_bf16_supported()
    sft_args = TrainingArguments(
        output_dir=str(args.out.parent / f"{args.out.name}-checkpoints"), per_device_train_batch_size=2,
        gradient_accumulation_steps=8, num_train_epochs=args.epochs, learning_rate=args.learning_rate, warmup_steps=args.warmup_steps,
        lr_scheduler_type="linear", weight_decay=0.01, optim="adamw_8bit", logging_steps=10, save_strategy="no",
        seed=args.seed, bf16=bf16, fp16=not bf16, report_to="none")
    # Padded to a multiple of 64 tokens: the compiled blocks build again for every new length, which made a short
    # cycle spend most of its time compiling (35 s a step instead of about 1).
    trainer = Trainer(model=model, args=sft_args, train_dataset=[encode(row) for row in rows],
                      data_collator=DataCollatorForSeq2Seq(tok, padding=True, label_pad_token_id=-100,
                                                                         pad_to_multiple_of=64))
    result = trainer.train()
    losses = [h["loss"] for h in trainer.state.log_history if "loss" in h]
    record["supervised"] = {"steps": result.global_step, "firstLoss": losses[0] if losses else None,
                            "lastLoss": losses[-1] if losses else None}
    del trainer

    if args.grpo_steps > 0:
        try:
            from datasets import Dataset
            from trl import GRPOConfig, GRPOTrainer

            chosen = [e for e in labels if len(e["values"]) > 1]
            rng.shuffle(chosen)
            dataset = Dataset.from_list([{"prompt": e["messages"][:2], "values": json.dumps(e["values"])} for e in chosen])

            def text_of(completion):
                return completion[0]["content"] if isinstance(completion, list) else completion

            def prompt_of(prompt):
                return prompt[-1]["content"] if isinstance(prompt, list) else prompt

            def value_reward(prompts, completions, values, **_):
                return [move_reward(text_of(c), prompt_of(p), json.loads(v)) for p, c, v in zip(prompts, completions, values)]

            def form_reward(completions, **_):
                return [shape_reward(text_of(c)) for c in completions]

            config = GRPOConfig(
                output_dir=str(args.out.parent / f"{args.out.name}-grpo"), learning_rate=5e-6, max_steps=args.grpo_steps,
                per_device_train_batch_size=8, gradient_accumulation_steps=1, num_generations=8,
                max_completion_length=64, temperature=1.0, logging_steps=5, save_strategy="no", seed=args.seed,
                bf16=bf16, fp16=not bf16, report_to="none", chat_template_kwargs=TEMPLATE, beta=0.0)
            grpo = GRPOTrainer(model=model, processing_class=tok, reward_funcs=[value_reward, form_reward],
                               args=config, train_dataset=dataset)
            grpo.train()
            history = grpo.state.log_history
            rewards = [h.get("reward") for h in history if h.get("reward") is not None]
            record["grpo"] = {"steps": args.grpo_steps, "firstReward": rewards[0] if rewards else None,
                              "lastReward": rewards[-1] if rewards else None, "positions": len(chosen)}
            del grpo
        except Exception as error:  # the supervised model still goes to the arena
            record["grpo"] = {"error": f"{type(error).__name__}: {str(error)[:400]}"}

    model.save_pretrained_merged(str(args.out), tokenizer, save_method="merged_16bit")
    config_path = args.out / "config.json"
    config = json.loads(config_path.read_text())
    if config.pop("quantization_config", None) is not None:
        config_path.write_text(json.dumps(config, indent=2))
    record["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    args.record.write_text(json.dumps(record, indent=1) + "\n")
    print(json.dumps(record, indent=1))


if __name__ == "__main__":
    main()

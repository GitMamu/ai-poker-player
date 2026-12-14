"""Send the fine-tuning notebook and its data to Kaggle and start it, private (roadmap Phase 5).

    python ml/llm/kaggle_push.py --data ml/llm/data/sample            # upload the data, then run the notebook
    python ml/llm/kaggle_push.py --data ml/llm/data/sample --no-run   # save it on Kaggle without running
    python ml/llm/kaggle_push.py --notebook-only                      # only rebuild ml/llm/finetune.ipynb

The notebook's source is ml/llm/finetune.py, in the percent format that Jupyter and VS Code open as cells; this
script turns it into ml/llm/finetune.ipynb. The data goes up as a private Kaggle dataset and the notebook as a
private notebook with a GPU and internet (for installing packages and downloading the base model). It needs the
Kaggle CLI, signed in (kaggle auth login); the Kaggle username comes from it and is never written to the repository.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE, NOTEBOOK = HERE / "finetune.py", HERE / "finetune.ipynb"
KERNEL_SLUG, DATASET_SLUG = "poker-llm-finetune", "poker-llm-data"


def cells_from_percent(text: str) -> list[dict]:
    """Splits a percent-format script at its '# %%' lines into notebook cells; '# %% [markdown]' cells are text."""
    cells = []
    for block in re.split(r"^(?=# %%)", text, flags=re.M):
        if not block.strip():
            continue
        header, _, body = block.partition("\n")
        if "[markdown]" in header:
            lines = [re.sub(r"^# ?", "", line) for line in body.strip("\n").splitlines()]
            cells.append({"cell_type": "markdown", "metadata": {}, "source": "\n".join(lines)})
        else:
            title = header.removeprefix("# %%").strip()
            code = (f"# {title}\n" if title else "") + body.strip("\n")
            cells.append({"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": code})
    return cells


def build_notebook() -> None:
    notebook = {"cells": cells_from_percent(SOURCE.read_text()), "nbformat": 4, "nbformat_minor": 5,
                "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
                             "language_info": {"name": "python"},
                             "generated_from": "ml/llm/finetune.py (edit that file, then run ml/llm/kaggle_push.py --notebook-only)"}}
    NOTEBOOK.write_text(json.dumps(notebook, indent=1) + "\n")


def kaggle(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["kaggle", *args], check=check, capture_output=True, text=True)


def username() -> str:
    match = re.search(r"username:\s*(\S+)", kaggle("config", "view").stdout)
    if not match or match.group(1) == "None":
        raise SystemExit("Sign in to the Kaggle CLI first: kaggle auth login")
    return match.group(1)


def push_data(user: str, data: Path) -> str:
    """Uploads the data folder as a private Kaggle dataset, or as a new version when it exists."""
    for name in ("train.jsonl", "info.json"):
        if not (data / name).exists():
            raise SystemExit(f"{data} has no {name}; make it with npm run llm:data")
    dataset = f"{user}/{DATASET_SLUG}"
    with tempfile.TemporaryDirectory() as folder:
        for path in data.iterdir():
            if path.is_file():
                (Path(folder) / path.name).write_bytes(path.read_bytes())
        meta = {"title": "Poker LLM training data", "id": dataset, "licenses": [{"name": "other"}]}
        (Path(folder) / "dataset-metadata.json").write_text(json.dumps(meta))
        exists = kaggle("datasets", "status", dataset, check=False).returncode == 0
        step = (["datasets", "version", "-p", folder, "-m", "new data"] if exists else ["datasets", "create", "-p", folder])
        result = kaggle(*step, check=False)
        print(result.stdout.strip() or result.stderr.strip())
        if result.returncode != 0:
            raise SystemExit("The data upload failed.")
    return dataset


def push_notebook(user: str, dataset: str, run: bool) -> None:
    with tempfile.TemporaryDirectory() as folder:
        (Path(folder) / "finetune.ipynb").write_text(NOTEBOOK.read_text())
        meta = {"id": f"{user}/{KERNEL_SLUG}", "title": KERNEL_SLUG, "code_file": "finetune.ipynb", "language": "python",
                "kernel_type": "notebook", "is_private": True, "enable_gpu": True, "enable_internet": True,
                "dataset_sources": [dataset], "competition_sources": [], "kernel_sources": []}
        (Path(folder) / "kernel-metadata.json").write_text(json.dumps(meta, indent=1))
        args = ["kernels", "push", "-p", folder, "--accelerator", "NvidiaTeslaT4"] + ([] if run else ["--no-run"])
        result = kaggle(*args, check=False)
        print(result.stdout.strip() or result.stderr.strip())
        if result.returncode != 0:
            raise SystemExit("The notebook upload failed.")
    print(f"Private notebook: https://www.kaggle.com/code/{user}/{KERNEL_SLUG}")
    print(f"Follow it: kaggle kernels status {user}/{KERNEL_SLUG}; results: kaggle kernels output {user}/{KERNEL_SLUG} -p <folder>")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, help="folder with train.jsonl, heldout.jsonl and info.json")
    parser.add_argument("--no-run", action="store_true", help="save the notebook on Kaggle without running it")
    parser.add_argument("--notebook-only", action="store_true", help="only rebuild ml/llm/finetune.ipynb")
    args = parser.parse_args()
    build_notebook()
    if args.notebook_only:
        print(f"wrote {NOTEBOOK}")
        return
    if not args.data:
        raise SystemExit("--data is needed to push")
    user = username()
    push_notebook(user, push_data(user, args.data), run=not args.no_run)


if __name__ == "__main__":
    main()

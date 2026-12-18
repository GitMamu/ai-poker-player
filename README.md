# AI Poker Player

An educational poker project for learning how a game engine, simple
opponents, reinforcement learning, and evolutionary experiments fit together.
Play hands in your browser, replay decisions, and run repeatable experiments.

**This is a teaching prototype, not a poker-strength player.** Its rules and
learning environments are intentionally simplified, and it is not intended for
real-money play.

## What I'm building, and why

Game AIs can make decisions in very different ways: fixed rules, evolution, looking ahead, or learning from
experience. This project builds **one of each** for poker and lets them play each other fairly, to see how
each one works, where it fails, and what actually makes an AI better.

```mermaid
flowchart LR
    q(["How do game AIs<br/>make decisions?"]) --> build["Build each kind<br/>of AI for poker"]
    build --> fair["Let them play each other<br/>on the same cards"]
    fair --> keep{"Proven<br/>better?"}
    keep -- yes --> ship["Becomes the<br/>new top opponent"]
    keep -- no --> learn["Find out why<br/>and try again"]
    learn --> build
    ship --> explain["Every bot explains<br/>its moves"]
    classDef rules fill:#eaeef2,stroke:#6e7781,color:#24292f
    classDef evo fill:#ddf4ff,stroke:#0969da,color:#0a3069
    classDef search fill:#fff8c5,stroke:#9a6700,color:#4d2d00
    classDef learned fill:#1f883d,stroke:#116329,color:#ffffff
    class q,build,fair,keep,learn rules
    class ship,explain learned
```

**Why poker?** It is harder than chess for an AI in some ways: you cannot see the other cards, luck plays a
part, and bluffing works. So an AI cannot just calculate the answer; it has to deal with not knowing.

**Why test so carefully?** In poker a bad bot can win a few hands by luck. Every comparison here replays the
same cards with the seats swapped and states how sure the result is, so "better" means really better, not
lucky.

## Open the web app

**[Play AI Poker → ai-poker-player.vercel.app](https://ai-poker-player.vercel.app)**

The app is published online, so the link works for anyone in any browser, with
no install. It updates automatically whenever `main` changes. To run it on your
own computer for development, see [Run it yourself](#run-it-yourself-for-development) below.

Jump to: [what each tab does](#using-the-web-page),
[the app's code](apps/web/src/App.tsx)

## The opponents: from simple rules to a learning AI

Each difficulty level is a different idea of how an AI can decide. They are ordered by measured strength:
each one beats the one below it.

```mermaid
flowchart BT
    subgraph rules["Rules written by hand"]
        direction BT
        l1["Beginner<br/>Random: any move"] --> l2["Easy<br/>Careful: only good cards"] --> l3["Medium<br/>Caller: always calls"] --> l4["Hard<br/>Aggressive: raises a lot"] --> l5["Expert<br/>Calculator: rates its cards"]
    end
    subgraph evo["Bred by evolution"]
        l6["Champion<br/>best of many bred bots"]
    end
    subgraph search["Thinks ahead"]
        l7["Master<br/>Thinker: plays the hand out<br/>200 times in its head"]
    end
    subgraph learned["Learned from experience"]
        l8["Grandmaster<br/>Neural net: trained on<br/>millions of hands"]
    end
    l5 --> l6 --> l7 --> l8
    classDef rules fill:#eaeef2,stroke:#6e7781,color:#24292f
    classDef evo fill:#ddf4ff,stroke:#0969da,color:#0a3069
    classDef search fill:#fff8c5,stroke:#9a6700,color:#4d2d00
    classDef learned fill:#1f883d,stroke:#116329,color:#ffffff
    class l1,l2,l3,l4,l5 rules
    class l6 evo
    class l7 search
    class l8 learned
```

## The AI keeps getting stronger

A new neural network only replaces Grandmaster if it beats the current champion on 2,000 fresh deals it has
never seen. The numbers are chips won per hand in that test (the middle of its 95% range):

```mermaid
flowchart LR
    t["Thinker<br/>champion until Dec 7"] -- "selfplay-v1 wins<br/>+0.30 per hand" --> s["selfplay-v1<br/>champion Dec 7"]
    s -- "evolved-v1 wins<br/>+0.18 per hand" --> e["evolved-v1<br/>champion Dec 8"]
    e -- "league-v2 wins<br/>+0.15 per hand" --> g["league-v2<br/>champion since Dec 10"]
    t -. "imitation-v1 loses<br/>−0.26 per hand" .-> x["imitation-v1<br/>not shipped"]
    classDef champ fill:#1f883d,stroke:#116329,color:#ffffff
    classDef old fill:#ddf4ff,stroke:#0969da,color:#0a3069
    classDef failed fill:#eaeef2,stroke:#6e7781,color:#57606a,stroke-dasharray:4 3
    class g champ
    class t,s,e old
    class x failed
```

- **imitation-v1** only copied the Thinker, and lost to it, so it was **not** shipped.
- **selfplay-v1** practised against itself and other bots, and became the first bot to beat the Thinker.
- **evolved-v1** came out of a tournament of six copies where only the best survived, and beat selfplay-v1.
- **league-v2** trained against "exploiters", networks whose only job was to find its weaknesses, and beat
  evolved-v1. A first try, league-v1, also beat evolved-v1 but was no better than the Thinker, so it was not
  shipped: Grandmaster must stay stronger than Master.

Every champion so far is kept in a hall of fame, and a new one must also hold its own against all of them, so
the AI cannot quietly get worse.

### The language model's bot arena

The language model (v2) was also put through a self-play loop: it played thousands of hands against itself,
league-v2 and the rule bots, every move was checked by playing out the alternatives, it trained on the better
moves, and each new version had to beat the old one on the same deals. Four runs and 15 cycles later, one
version passed on 400 deals but not on 1,200 fresh ones, so **v2 is still the model the game uses**. Reward
training (GRPO) made it worse and was turned off.

How much data the model needs: trained from scratch on more and more of the teacher's moves, it jumps with the
first 250 examples (they teach the common, simple spots), climbs slowly (the rest are rarer, harder spots), and
with all 9,595 gets close to the teacher, which is its ceiling because it learns by copying the teacher. More
self-play data after that did not help: it changed only about 2% of the moves, by too little to show. The
analysis explains each result.

![Chips per hand against the bots by number of training examples, with the teacher's level](ml/analysis/charts/learning-curve-chips.svg)

![Pooled gain of every self-play candidate against its champion, with 90% ranges](ml/analysis/charts/pooled-gain.svg)

All charts with their numbers: [analysis](ml/analysis/README.md); every run, failures included:
[log](ml/runs/2026-12-14-llm-loop/log.md).

## Run it yourself (for development)

You only need this to change the code; to play, use the link above.
Install Node.js 22 and npm, then open a terminal in the repository folder:

```bash
npx --yes pnpm@10.4.1 install --frozen-lockfile
npm run dev
```

Open the address printed in the terminal. Keep the terminal open while using
the app; press `Ctrl+C` to stop it. The first startup builds the poker engine
automatically. No account or external service is needed.
For prerequisites and platform-specific commands, see
[Windows, macOS, and Linux setup](docs/setup.md).

Before pushing, `npm run check` runs every check the GitHub CI runs (tests, type check, build, engine fixtures,
Python tests) on your own computer, so nothing depends on GitHub Actions.

Where the project stands, model by model: [project status](docs/status.md). How to repeat any result, with what
was checked by doing it again and the known gaps: [reproducibility](docs/reproducibility.md).

Start with [Your first poker experiment](docs/getting-started.md) for a guided
hand, a poker glossary, and examples of working with an AI coding agent.

## Using the web page

New visitors first see an 8-bit arcade poker machine. Click the coin, or drag
it into the slot with the mouse or a finger: it turns edge-on, drops in with a
short coin chime, the slot lights up green, the machine's screen deals a small
table, and the view dives into the game. The machine scales to any screen, from
phones to large monitors. The intro plays once per browser session; **Skip »**
or `Esc` skips it, and adding `?intro` to the address shows it again. With
reduced motion turned on in the system settings, it finishes almost at once.

The page then shows a poker table with a panel of seven tabs on the right. Hide
the panel with **Hide »** and bring it back with **« Menu**. The buttons at the
top switch the language between English, German, French, and Italian; poker
words such as fold, call, raise, flop, and river stay in English, as at real
tables. The app remembers your choice.

The **Joker** card on the left edge opens the poker helper. It shows your cards,
the hand you have right now, your chance to win against the players still in
the hand, how likely each hand is by the river (pair, two pair, straight, …),
and, when you face a bet, whether calling pays off in the long run (pot odds).
The helper only uses your own cards and the board; it never looks at other
players' cards. With **Show all cards** on (Tech tab) or in Replay, each seat
also shows its chance to win on the table.

| Tab | What you can do |
| --- | --- |
| **Game** | **Learn to play** has four short guided hands for beginners (the buttons, what beats what, pot odds, bluffing). The **Daily challenge** is here too: one fixed hand a day, the same cards for everyone, against an opponent that changes daily; your first try counts and you can copy your score to share. Choose 2–8 players and an opponent, either by difficulty (Beginner, Easy, Medium, Hard, Expert, Champion, Master) or by picking a bot, then use the action buttons under the table. Turn on **Coach mode** and, after each hand, the coach says which of your decisions were fine and which cost chips. Turn off **Play against the computer** to control every seat yourself (pass-and-play). **New hand** deals the next seed. |
| **Bots** | The **Bot arena** lets every bot you choose (any bot in the list: built-in, Adaptive, built by you, or bred in Evolve) play every other and ranks them. **Build your own bot** with three sliders (tightness, aggression, bluff rate), test it against every built-in bot, save it, and play against it. See the built-in bots and compare any two on mirrored deals: net chips, deals won, a 95% range, and how often each folds, checks, calls, or raises. |
| **Learn** | Train CFR and Q-learning on Kuhn poker, a tiny 3-card game. Watch CFR's exploitability fall, test both against a cautious opponent, and read the strategy CFR learned. |
| **Evolve** | Run generations of heuristic bots and **watch the run as it goes**: each generation appears the moment it finishes, with a progress bar and a table of its best bot's win rate and chips per deal against five built-in bots (the same fresh deals every time, so the generations can be compared) and how its strategy changed. Each generation also shows which bots were **kept** and which were **eliminated**, plus their mutated children. Then play against the champion. |
| **Replay** | Step through the current hand or auto-play it at 1x, 4x, or 16x. Replay never changes the live hand. **Share this hand** gives a link that replays the hand for anyone who opens it, with no server involved. The **Decision** panel shows, for each player action, the pot, what a call cost, the pot odds it needed, and the acting player's chance to win from their own cards; a list of all decisions lets you jump to any one. |
| **Stats** | Your own numbers from the hands you finish against the computer: hands won, chips won or lost, how often you fold, check, call, and raise, how often you play and raise before the flop, and how you do against each opponent. The **Exploit me** report shows what a smart opponent has learned about you after 10 hands (do you fold too much, never fold, or raise a lot?) and how the **Adaptive** bot changes to beat it. The coach's findings are here too: how many decisions were mistakes, how often your raises are bluffs, and your biggest mistakes, each one with a Watch button. The latest hands can be watched again in Replay. Hands are saved only in this browser and can be deleted here. |
| **Tech** | Hand seed, **Show all cards**, decision explanations, a speed test, event export/import, settlement details, and the raw hand history. |

Bots, Learn, and Evolve show the seed they used and run in a background Web
Worker, so the page stays responsive. The same settings always give the same
result.

Everything runs in your browser: there is no server, account, or external
service. `npm run build` produces static files in `apps/web/dist` that any
static host can serve.

## What works today

- **Web app:** an 8-bit arcade look that fits the window on laptops and
  desktops, a coin-machine intro (click or drag the coin; scales to any
  screen), and four languages (English, German, French, Italian).
- **Odds:** the Joker helper and per-seat win chances, estimated from 3,000
  seeded simulated deals in a background Web Worker.
- **Poker table:** deterministic Hold'em hands with 2–8 seats, legal actions,
  community cards, side pots, hand history, and replay import/export.
- **Simple opponents:** seeded rule-based bots (check/call, random,
  conservative, aggressive, probability-aware, and an evolved Champion) compared on mirrored deals with
  action counts, chip returns, and approximate confidence intervals, plus the Thinker, which simulates
  run-outs of its cards and the board before every move and beats all of them.
- **Learning experiments:** Kuhn poker with CFR and Q-learning in the browser
  and from the command line, plus an early heads-up Hold'em Q-learning
  experiment against a fixed baseline (command line only). The Hold'em learner
  is separate from the browser bots.
- **Evolution:** reproducible heads-up tournaments that keep the top parents and
  create mutated heuristic bots; the champion is judged on held-out deals.
- **Explanations:** an optional, provider-neutral explanation layer displays
  structured decision information. No external LLM provider is connected.
- **Language model (beta):** a small model, Liquid AI's LFM3-1.7B, is
  fine-tuned on the best bots' play in private Kaggle notebooks. Players then
  play against it in their own browser: the game downloads the finished model
  once from Hugging Face and runs it on the player's device with WebGPU, as a
  talking opponent and coach, with no server in between. The speed test page
  (`/speed-test.html`) shows it answers a move in about 1 second; the fine-tuned model (v2) plays,
  talks at the table, chats between hands and answers questions about a hand. See Phase 5
  of the [roadmap](docs/roadmap.md).

The engine resets stacks each hand, uses fixed blinds and a three-raise cap.
Opponents' cards stay face down until a contested showdown; the Replay tab and
**Show all cards** on the Tech tab reveal them. New hands award odd chips
starting left of the button; older version 1 replays retain their original
button-inclusive rule. Imported hands stay paused until you choose an action or
select **Resume live play**. See [project details](docs/project-reference.md)
for rule, replay, and evaluation limitations.

## Try an experiment

Run commands from the repository folder:

```bash
npm run agents:evaluate -- 1000
npm run rl:compare -- 1000 1000 42
npm run agents:learn-holdem -- 1000 500 42 1000042
npm run evolution:run -- 2 10
```

The Hold'em example trains on seed range starting at `42` and evaluates on a
separate range starting at `1000042`. Its coarse observations and fixed
check-or-call opponent make it a learning exercise, not evidence of strong
play. Small samples and confidence intervals can be misleading. The
[beginner guide](docs/getting-started.md) explains the output and limitations.

## Development

```bash
npm test
npm run typecheck
npm run build
```

`npm run check` runs everything the CI runs. Two developer pages ship with the site but are not linked from the
game: `/speed-test.html` times one model move, and `/llm-gate.html` runs the language-model gate in the browser.
Questions, ideas and bug reports are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), the
[code of conduct](CODE_OF_CONDUCT.md) and the [security policy](SECURITY.md).

The engine is pure TypeScript and uses explicit seeds. Python is optional: it
regenerates PokerKit verification fixtures, and it is where new machine-learning
work will live (see the [roadmap](docs/roadmap.md)); see the
[setup guide](docs/setup.md#optional-fixture-regeneration).

| Path | Purpose |
| --- | --- |
| `apps/web` | Browser table and tabs: play, bots, learning, evolution, replay, dev tools |
| `packages/poker-engine` | Deterministic poker rules and settlement |
| `packages/agents` | Baseline bots, simulations, evaluation, and Hold'em experiment |
| `packages/rl` | Separate Kuhn poker learning experiments |
| `packages/evolution` | Tournaments, selection, mutation, and lineage |
| `packages/explanations` | Optional explanation interfaces |

## Direction

The original milestones establish a replayable poker engine, baseline agents,
small learning examples, evolutionary tournaments, and an explanation
foundation, and the tabbed web page brings them together in one place. All
of these milestones are done, and the page is published on Vercel. Next steps
deepen learning and evaluation without claiming a production-ready or strong
poker player:

- hand review, difficulty levels, a stats dashboard, coach mode, bots that
  profile your play after about 10 hands, and a daily challenge;
- smarter agents (opponent modelling, Monte Carlo search, self-critique);
- a small learned policy network, league training, and an
  optional language-model agent to play against;
- online play (multiplayer rooms, leaderboard, opt-in shared hand data).

The [roadmap](docs/roadmap.md) lays out each phase, its rules, and the open
questions.

Read [PLAN.md](PLAN.md) for the architecture, milestones, learning path, and
testing strategy. [AGENTS.md](AGENTS.md) describes the repository's rules for
AI-assisted changes.

## Presentation (17.12.2026)

This project was part of a module at FHNW. The slides below (a single HTML file) outline my
presentation, set in a small 3D recreation of the city of Basel. Each stop in the city is one
chapter of the project: click a building, or press → to walk through it.

[![The presentation: a small 3D recreation of Basel](presentation/preview.jpg)](presentation/ai-poker-player-slides.html)

**Open it:** download [`presentation/ai-poker-player-slides.html`](presentation/ai-poker-player-slides.html)
(on that page: "Download raw file") and double-click it. It is one file and runs offline in any
current browser; no install needed. ← / → step through the slides, F toggles fullscreen.

## License

The code is MIT, see [LICENSE](LICENSE).

The language model the game can load,
[HugMamu/ai-poker-player-lfm3-v2](https://huggingface.co/HugMamu/ai-poker-player-lfm3-v2), is not
covered by the MIT licence: it is a fine-tuned derivative of Liquid AI's LFM3-1.7B and is
distributed under Liquid AI's LFM Open License v1.0, included in that repository.

## Privacy

The app has no accounts, no analytics and no server of its own. Hands, settings and the bots you
build stay in your browser's local storage. Loading the language model downloads it from Hugging
Face, which then sees your IP address like any download; the site itself is hosted on Vercel.

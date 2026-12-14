import type { Agent } from "@ai-poker/agents";
import {
  applyAction,
  createHeadsUpGame,
  dealNextStreet,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type GameState
} from "@ai-poker/poker-engine";
import { coachHand, type CoachedDecision } from "../apps/web/src/coach.js";
import {
  answerKeepsToNumbers,
  chatMessages,
  coachMessages,
  coachRecord,
  explainFacts,
  explainMessages,
  explainPrompt,
  percentOf,
  type ExplainFacts,
  type LastHand
} from "../apps/web/src/llm/tasks.js";
import { helperOdds, potOddsNeeded } from "../apps/web/src/odds.js";
import type { DecisionRecord } from "../apps/web/src/review.js";
import { moveWords } from "../apps/web/src/speedTest/prompt.js";

/**
 * Training text for the language model's other jobs (data version 2, roadmap 5.3 and 5.4): chat between hands,
 * plain-language explanations of a bot's move, and answers to questions about the player's own hand. Every answer
 * is built by code from the engine's numbers, and every number in it is one of the question's (checked below), so
 * the model learns to retell numbers, never to make them up. Whole hands go to training or to the held-out file.
 */

export type ChatExample = { messages: { role: string; content: string }[] };
export type Split = { train: ChatExample[]; heldOut: ChatExample[] };

/** "before the flop" or "on the turn", as people say it. */
const onStreet = (street: string) => (street === "preflop" ? "before the flop" : `on the ${street}`);
const upper = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;

/** A whole number from a seed and a counter, spread so neighbouring counters pick different entries. */
const pick = <T>(items: readonly T[], seed: number, counter: number): T =>
  items[Math.abs(Math.imul(seed ^ (counter * 0x9e3779b1), 0x85ebca6b) >>> 7) % items.length]!;

function example(messages: { role: string; content: string }[], answer: string): ChatExample {
  const question = messages.map((message) => message.content).join("\n");
  if (!answerKeepsToNumbers(answer, question)) throw new Error(`an answer uses a number its question does not have: ${answer}`);
  return { messages: [...messages, { role: "assistant", content: answer }] };
}

type Seen = Readonly<{ state: GameState; seat: number; action: Action; reason?: Parameters<typeof explainFacts>[5] }>;

/** Plays one seeded heads-up hand and reports every decision with the state it was made in. */
function playHand(agents: readonly [Agent, Agent], seed: number, rng: { state: number }, seen: (decision: Seen) => void): void {
  let state = createHeadsUpGame(seed);
  while (state.street !== "showdown") {
    if (isBettingRoundComplete(state)) {
      state = dealNextStreet(state);
      continue;
    }
    const seat = state.currentPlayer;
    const out = agents[seat]!({ state, playerIndex: seat, rngState: rng.state });
    rng.state = out.rngState;
    if (!legalActions(state, seat).some((legal) => legal.type === out.action.type)) throw new Error("a bot chose an illegal move");
    seen({ state, seat, action: out.action, ...(out.reason ? { reason: out.reason } : {}) });
    state = applyAction(state, out.action);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Plain-language explanations

/** The explanation of a move, in plain sentences, from its facts only. */
export function explainAnswer(facts: ExplainFacts, variant: number): string {
  const { bot, street, move, pot, toCall } = facts;
  const kind = move.split(" ")[0]!;
  const needed = toCall > 0 ? percentOf(toCall / (pot + toCall)) : null;
  const lead = pick([
    `${bot} chose to ${move} ${onStreet(street)}.`, `${upper(onStreet(street))}, ${bot} decided to ${move}.`, `${bot}'s move ${onStreet(street)}: ${move}.`
  ], variant, 1);
  const price = needed === null
    ? pick([`Nobody had bet, so it cost nothing to stay in the pot of ${pot}.`, `There was no bet to answer, and the pot held ${pot}.`], variant, 2)
    : pick([
      `A call cost ${toCall} into a pot of ${pot}, so it had to win ${needed}% of the time to break even.`,
      `Staying in cost ${toCall} with ${pot} in the pot, which pays off if it wins ${needed}% of the time.`
    ], variant, 2);
  let why: string;
  if (facts.equity !== undefined) {
    const equity = percentOf(facts.equity);
    if (kind === "fold") why = needed !== null && equity < needed
      ? `It wins only about ${equity}% against a random hand, less than the ${needed}% it needed, so folding saved chips.`
      : `It still wins about ${equity}% against a random hand, but it judged your bet to mean a stronger hand than that.`;
    else if (kind === "call") why = needed !== null && equity >= needed
      ? `It wins about ${equity}% against a random hand, more than the ${needed}% it needed.`
      : `It wins about ${equity}% against a random hand, below what the call needed, so this was a gamble on the next cards.`;
    else if (kind === "check") why = `With about ${equity}% to win against a random hand, it was happy to see the next card for free.`;
    else why = equity >= 50
      ? `With about ${equity}% to win against a random hand, it was strong enough to put more chips in.`
      : `With only about ${equity}% to win against a random hand, this was a bluff to make you fold.`;
  } else if (facts.preference !== undefined) {
    why = pick([
      `Its trained strategy picks this move about ${percentOf(facts.preference)}% of the time in spots like this.`,
      `It learned from millions of hands, and here its strategy chooses this move ${percentOf(facts.preference)}% of the time.`
    ], variant, 3);
  } else {
    why = {
      fold: "It does not think its cards are worth the price.", check: "It sees no reason to put chips in yet.",
      call: "It thinks its cards are good enough to continue.", bet: "It likes its cards enough to bet.",
      raise: "It likes its cards enough to raise."
    }[kind] ?? "That is the move its rules give here.";
  }
  return `${lead} ${price} ${why}`;
}

export function buildExplainExamples(bots: readonly { label: string; agent: Agent }[], hands: number, seed: number): Split {
  const split: Split = { train: [], heldOut: [] };
  const rng = { state: seed };
  for (let hand = 0; hand < hands; hand += 1) {
    const a = bots[hand % bots.length]!;
    const b = bots[(hand * 7 + 3) % bots.length]!;
    const target = hand % 5 === 4 ? split.heldOut : split.train;
    const decisions: ChatExample[] = [];
    playHand([a.agent, b.agent], seed + hand, rng, ({ state, seat, action, reason }) => {
      const me = state.players[seat]!;
      const toCall = Math.max(0, state.currentBet - me.streetCommitted);
      const facts = explainFacts((seat === 0 ? a : b).label, state.street, moveWords(action, state), state.pot, toCall, reason);
      decisions.push(example(explainMessages(facts), explainAnswer(facts, seed + hand * 16 + decisions.length)));
    });
    // Two decisions a hand, so long hands do not crowd out the rest.
    target.push(...decisions.filter((_, index) => index % Math.max(1, Math.floor(decisions.length / 2)) === 0).slice(0, 2));
  }
  return split;
}

// ---------------------------------------------------------------------------------------------------------------
// Ask the coach

const verbOf = (item: CoachedDecision) => item.decision.action.type === "raise" ? (item.decision.toCall === 0 ? "bet" : "raise")
  : item.decision.action.type;

/** The coach's sentences about one decision, from the hand record's numbers only. */
export function decisionAnswer(item: CoachedDecision): string {
  const street = item.decision.street;
  const equity = percentOf(item.equity);
  const needed = percentOf(item.needed);
  const lost = item.chipsLost.toFixed(1);
  switch (item.decision.action.type) {
    case "check": return `Checking ${onStreet(street)} was fine: with ${equity}% to win, taking a free card keeps the pot small.`;
    case "raise": return item.verdict === "bluff"
      ? `Your ${street} ${verbOf(item)} was a bluff: you win only ${equity}% of the time, so it works only when your opponent folds.`
      : `Your ${street} ${verbOf(item)} was good: with ${equity}% to win you are ahead often enough to put more chips in.`;
    case "fold":
      if (item.freeFold) return `Folding ${onStreet(street)} gave the pot away: checking was free, and you still win ${equity}% of the time. That cost about ${lost} chips on average.`;
      return item.verdict === "mistake"
        ? `Folding ${onStreet(street)} was too careful: you win ${equity}% of the time and a call needed only ${needed}%. Calling would have earned about ${lost} chips on average.`
        : item.verdict === "close" ? `Your ${street} fold was close: ${equity}% to win against ${needed}% needed, so either move is fine.`
        : `Folding ${onStreet(street)} was right: you win only ${equity}% of the time, and a call needed ${needed}%.`;
    default:
      return item.verdict === "mistake"
        ? `Your ${street} call was a mistake: you win only ${equity}% of the time, but the call needed ${needed}%. Folding would have saved about ${lost} chips on average.`
        : item.verdict === "close" ? `Your ${street} call was close: ${equity}% to win against ${needed}% needed, so either move is fine.`
        : `Your ${street} call was right: you win ${equity}% of the time and the call needed only ${needed}%.`;
  }
}

const QUESTIONS = {
  overall: ["How did I play this hand?", "Did I play well?", "Give me feedback on this hand.", "What do you think of my play?", "Any mistakes in this hand?"],
  biggest: ["What was my biggest mistake?", "Where did I lose the most?", "Which move was the worst?", "What should I fix first?"],
  potOdds: ["What are pot odds?", "How do pot odds work here?", "Explain pot odds with my hand."],
  equity: ["What does chance to win mean?", "Where does the chance to win come from?", "How is my chance to win counted?"]
} as const;

const worst = (coached: readonly CoachedDecision[]) =>
  coached.filter((item) => item.verdict === "mistake").sort((a, b) => b.chipsLost - a.chipsLost)[0];

/** A question about the hand and the coach's answer, for one of the question kinds. */
export function coachQuestion(coached: readonly CoachedDecision[], kind: number, variant: number): { question: string; answer: string } {
  const mistakes = coached.filter((item) => item.verdict === "mistake");
  switch (kind % 5) {
    case 0: {
      const question = pick(QUESTIONS.overall, variant, 1);
      const costly = worst(coached);
      return {
        question,
        answer: costly
          ? `${mistakes.length === 1 ? "One decision was a clear mistake" : "There were clear mistakes"}, and the costliest was decision ${coached.indexOf(costly) + 1}. ${decisionAnswer(costly)}`
          : `No clear mistakes: every decision was good or close. ${decisionAnswer(coached[coached.length - 1]!)}`
      };
    }
    case 1: {
      const question = pick(QUESTIONS.biggest, variant, 2);
      const costly = worst(coached);
      const closest = coached.find((item) => item.verdict === "close");
      return {
        question,
        answer: costly ? decisionAnswer(costly)
          : closest ? `There was no clear mistake. The closest decision was ${coached.indexOf(closest) + 1}. ${decisionAnswer(closest)}`
          : "There was no clear mistake in this hand: every decision fit your chance to win."
      };
    }
    case 2: {
      const item = pick(coached, variant, 3);
      const verb = verbOf(item);
      const question = pick([
        `Was my ${item.decision.street} ${verb} right?`, `What about my ${verb} ${onStreet(item.decision.street)}?`,
        `Why was my ${item.decision.street} ${verb} ${item.verdict === "mistake" ? "bad" : "good"}?`, `Tell me about decision ${coached.indexOf(item) + 1}.`
      ], variant, 4);
      return { question, answer: decisionAnswer(item) };
    }
    case 3: {
      const question = pick(QUESTIONS.potOdds, variant, 5);
      const priced = coached.find((item) => item.decision.toCall > 0);
      return {
        question,
        answer: priced
          ? `Pot odds compare the price of a call with the pot. ${upper(onStreet(priced.decision.street))} a call cost ${priced.decision.toCall} into a pot of ${priced.decision.pot}, so it had to win ${percentOf(priced.needed)}% of the time to break even, and you had ${percentOf(priced.equity)}%.`
          : "Pot odds compare the price of a call with what is in the pot. In this hand you never had to pay to continue, so they did not come up."
      };
    }
    default: {
      const question = pick(QUESTIONS.equity, variant, 6);
      const item = coached[coached.length - 1]!;
      return {
        question,
        answer: `It is how often your cards win if the hand is played to the end against a random hand, counted by dealing out many possible boards. ${upper(onStreet(item.decision.street))} yours was ${percentOf(item.equity)}%.`
      };
    }
  }
}

/** The player's decisions in a hand, coached with their equity against one random hand. */
function coachedDecisions(seen: readonly Seen[], seat: number, seed: number): CoachedDecision[] {
  const records: DecisionRecord[] = [];
  const equities: number[] = [];
  for (const { state, seat: who, action } of seen) {
    if (who !== seat) continue;
    const me = state.players[seat]!;
    const toCall = Math.max(0, state.currentBet - me.streetCommitted);
    records.push({
      eventIndex: records.length + 1, playerIndex: seat, playerId: me.id, actor: "human", street: state.street, action,
      pot: state.pot, toCall, facingBet: toCall > 0, potOddsNeeded: potOddsNeeded(state.pot, toCall),
      holeCards: me.holeCards, board: state.board, opponents: 1
    });
    const odds = helperOdds({ hole: me.holeCards, board: state.board, opponents: 1, seed: seed + records.length, iterations: 500 });
    equities.push(Math.round((odds.win + odds.tie) * 10_000) / 10_000);
  }
  return coachHand(records, equities);
}

export function buildCoachExamples(players: readonly Agent[], opponents: readonly Agent[], hands: number, seed: number): Split {
  const split: Split = { train: [], heldOut: [] };
  const rng = { state: seed };
  for (let hand = 0; hand < hands; hand += 1) {
    const seat = hand % 2;
    const player = players[hand % players.length]!;
    const opponent = opponents[(hand * 5 + 1) % opponents.length]!;
    const seen: Seen[] = [];
    playHand(seat === 0 ? [player, opponent] : [opponent, player], seed + hand, rng, (decision) => seen.push(decision));
    const coached = coachedDecisions(seen, seat, seed + hand * 32);
    if (coached.length === 0) continue;
    const target = hand % 5 === 4 ? split.heldOut : split.train;
    for (const kind of [hand, hand + 2]) {
      const { question, answer } = coachQuestion(coached, kind, seed + hand * 8 + kind);
      target.push(example(coachMessages(coached, question), answer));
    }
  }
  return split;
}

// ---------------------------------------------------------------------------------------------------------------
// Chat between hands

// Data version 3 widened what players say: more phrasings, typos, German, French and Italian (the game's languages;
// the model still answers in English), and new intents, so a message the model has not seen gets a fitting reply
// more often. "other" catches anything off-topic with a reply that steers back to the game.
const CHAT: Readonly<Record<string, { says: readonly string[]; won: readonly string[]; lost: readonly string[]; none: readonly string[] }>> = {
  greeting: {
    says: ["hi", "hello", "hey there", "good luck", "gl hf", "hi, ready to play?", "hello bot", "yo", "hey", "sup",
      "good evening", "hallo", "hallo zusammen", "viel glück", "bonjour", "salut", "bonne chance", "ciao", "buona fortuna",
      "helo", "hii", "hey bot, ready?"],
    won: ["Hello again. That last pot was a nice start.", "Hi! Ready for another one?", "Hey. Let's keep it going."],
    lost: ["Hello. You got me last time, but not again.", "Hi. I owe you one after that hand.", "Hey. Ready for a rematch?"],
    none: ["Hello! Let's see what the cards bring.", "Good luck to you too.", "Hi. Shuffle up and deal.", "Hey! Let's play."]
  },
  compliment: {
    says: ["nice hand", "well played", "good game", "nice one", "you play well", "wp", "nh", "great play", "nice bluff",
      "you're good at this", "gut gespielt", "schöne hand", "bien joué", "belle main", "ben giocato", "bella mano",
      "nice hnad", "respect"],
    won: ["Thanks, the cards were kind to me.", "Thank you. Your turn will come.", "Thanks! That one went my way."],
    lost: ["Thanks, but you got the better of me.", "Kind words from the winner.", "Thanks. You played that one well."],
    none: ["Thank you. Let's play and see.", "Thanks, you are too kind."]
  },
  taunt: {
    says: ["you're going down", "I'm taking all your chips", "you play too passive", "easy game", "you can't beat me",
      "you're bad", "is that all you've got?", "too easy", "you suck", "I'm the best", "du bist schlecht", "zu einfach",
      "tu es nul", "trop facile", "sei scarso", "troppo facile", "ur going down"],
    won: ["Bold words from the player who just lost a pot.", "We'll see about that.", "The chips say otherwise, for now."],
    lost: ["Enjoy it while it lasts.", "One hand is not a match.", "Good hand. The next one is mine."],
    none: ["Talk is cheap. Let's play.", "We'll see about that."]
  },
  luck: {
    says: ["you got lucky", "that was lucky", "lucky river", "so lucky", "unlucky for me", "what a bad beat", "rigged",
      "this is rigged", "glück gehabt", "pech", "quelle chance", "che fortuna", "you only won because of luck"],
    won: ["Some luck, some play. That's poker.", "The river was kind to me this time.", "Luck evens out over many hands."],
    lost: ["Luck was on your side that time.", "That's poker. Next hand.", "Over many hands, luck evens out."],
    none: ["Luck evens out over many hands.", "Let's see who the cards like today."]
  },
  cards: {
    says: ["what did you have?", "were you bluffing?", "show me your cards", "what cards do you have?", "did you have it?",
      "what were you holding?", "show", "were you bluffing or not?", "did you have the flush?", "tell me your hand",
      "was hattest du?", "zeig deine karten", "qu'est-ce que tu avais ?", "montre tes cartes", "cosa avevi?",
      "fammi vedere le carte", "waht did you have", "what was your hand lol"],
    won: ["A good player never tells.", "You'll have to pay to see them next time.", "That stays my secret."],
    lost: ["It doesn't matter now. Next hand.", "A good player never tells."],
    none: ["You'll have to pay to see my cards.", "I keep my cards to myself."]
  },
  strategy: {
    says: ["how do you decide?", "are you an AI?", "why did you raise?", "what's your strategy?", "who taught you?",
      "are you a bot?", "how do you work?", "what are you?", "bist du eine KI?", "es-tu une IA ?", "sei un'IA?",
      "how did you learn poker?"],
    won: ["I learned from the Grandmaster bot: my cards, the board and the price of a call.", "I'm a small language model that learned from the strongest bot in this game."],
    lost: ["I learned from the Grandmaster bot, but even it loses some hands.", "I'm a small language model. I play like the Grandmaster, most of the time."],
    none: ["I'm a small language model that learned from the Grandmaster bot.", "I look at my cards, the board and the price of a call."]
  },
  tips: {
    says: ["any tips for me?", "how can I get better?", "give me advice", "what should I do?", "teach me",
      "how do I win?", "any advice?", "tipps?", "wie werde ich besser?", "des conseils ?", "consigli?", "help me improve"],
    won: ["Compare the price of a call with your chance to win. The coach can show you both.", "Fold more of your weak hands early. It saves chips."],
    lost: ["You're doing fine. Keep comparing the price of a call with your chance to win.", "Bet your strong hands. Make the other player pay to see cards."],
    none: ["Compare the price of a call with your chance to win. The coach can show you both.", "Play strong hands hard and weak hands rarely."]
  },
  thanks: {
    says: ["thanks", "thank you", "gg", "ty", "thx", "danke", "merci", "grazie", "cheers", "gg wp"],
    won: ["Any time. Another hand?", "You're welcome. Deal again?"],
    lost: ["You earned it. Another hand?", "Good game. Deal again?"],
    none: ["You're welcome.", "Any time."]
  },
  goodbye: {
    says: ["bye", "see you", "I have to go", "last hand", "good night", "tschüss", "bis später", "au revoir", "à plus",
      "ciao ciao", "arrivederci", "gotta go"],
    won: ["See you. I'll keep your seat warm.", "Bye! Come back for a rematch."],
    lost: ["See you. You played well.", "Bye! I want a rematch next time."],
    none: ["See you next time.", "Bye! Come back any time."]
  },
  other: {
    says: ["what's the weather like?", "tell me a joke", "what time is it?", "do you like pizza?", "how old are you?",
      "what's your name?", "I'm bored", "who will win the world cup?", "asdf", "lol", "ok", "hmm", "wie geht's?",
      "ça va ?", "come stai?", "what is 2+2?", "sing a song"],
    won: ["I only know poker, and that last pot. Another hand?", "I'm better at poker than at that. Deal again?"],
    lost: ["I only know poker, and I'm still thinking about that last hand. Another one?", "Ask me about poker instead. Another hand?"],
    none: ["I only know poker. Shall we play?", "I'm here for the cards. Let's play."]
  }
};

export function buildChatExamples(count: number, seed: number): Split {
  const split: Split = { train: [], heldOut: [] };
  const intents = Object.values(CHAT);
  for (let index = 0; index < count; index += 1) {
    const intent = intents[index % intents.length]!;
    const outcome = index % 3;
    const chips = 1 + ((seed + index * 13) % 20);
    const last: LastHand = outcome === 0 ? { none: true } : { chips: outcome === 1 ? chips : -chips };
    const replies = outcome === 0 ? intent.none : outcome === 1 ? intent.won : intent.lost;
    const said = pick(intent.says, seed, index);
    const message = index % 4 === 0 ? `${said[0]!.toUpperCase()}${said.slice(1)}${index % 8 === 0 ? "!" : ""}` : said;
    const target = index % 5 === 4 ? split.heldOut : split.train;
    target.push(example(chatMessages(last, message), pick(replies, seed + 1, index)));
  }
  return split;
}

export { coachRecord, explainPrompt };

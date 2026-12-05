// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// your text to the commentator, who answers it out loud.
//
// The show plan: the energy tag sets the volume, then the one or two facts
// that matter most since the last line (a comeback, a lead change, a swing,
// flips and bombs, the gains). In quiet stretches, a story from the running
// stats keeps the tension up. The score comes only every few lines and on big
// moments, and the result only on the final and the wrap-up: no spoilers.
import { ENERGY_TAGS } from "@/lib/cast/events";
import type { LiveState, LiveUpdate } from "@/lib/cast/events";
import type { Side, Standing } from "@/lib/cast/types";

const MAX_WORDS = 60;

/** One sentence of the update. Required sentences are never dropped. */
type Sentence = { text: string; required?: boolean };

const other = (side: Side): Side => (side === "red" ? "blue" : "red");
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Picks a phrasing by line number, so two lines in a row never match. */
function pick(line: number, options: string[]): string {
  return options[((line % options.length) + options.length) % options.length];
}

/** "Bot 1 up 6", "Bot 2 up 4" or "level", from a red-minus-blue gap. */
function gapText(state: LiveState, gap: number): string {
  if (gap > 0) return `${state.red} up ${gap}`;
  if (gap < 0) return `${state.blue} up ${-gap}`;
  return "dead level";
}

function record(s: Standing | null): string {
  if (!s) return "no record yet";
  return `seed ${s.rank}, record ${s.w}-${s.d}-${s.l}, ${s.points} points`;
}

function pregame(state: LiveState): Sentence[] {
  const { red, blue, stakes } = state;
  const out: Sentence[] = [
    { text: `${red} takes red: ${record(stakes.red)}.`, required: true },
    { text: `${blue} takes blue: ${record(stakes.blue)}.`, required: true },
  ];
  if (stakes.red && stakes.blue) {
    const gap = Math.abs(stakes.red.points - stakes.blue.points);
    out.push({
      text:
        gap <= 3
          ? `Only ${gap} points apart in the standings, so this one matters.`
          : `${gap} points split them in the standings, and the underdog wants that gap closed.`,
    });
  }
  out.push({ text: `${state.lastTurn} turns to settle it.` });
  return out;
}

function start(update: LiveUpdate, state: LiveState): Sentence[] {
  const { red, blue, lastTurn } = state;
  const out: Sentence[] = [
    {
      text: pick(update.line, [
        `The game is on! ${red} in red, ${blue} in blue, ${lastTurn} turns ahead.`,
        `And we are underway, ${red} against ${blue}, ${lastTurn} turns to play.`,
        `Here we go! ${blue} and ${red} start painting.`,
      ]),
      required: true,
    },
  ];
  if (update.swing) out.push(swingSentence(update, state, update.line));
  return out;
}

/** The swing, with its number. */
function swingSentence(
  update: LiveUpdate,
  state: LiveState,
  line: number,
): Sentence {
  const { side, amount } = update.swing!;
  const n = state[side];
  return {
    text: pick(line, [
      `${n} moves the gap ${amount} squares in a few turns.`,
      `A ${amount}-square swing toward ${n}, in just a few turns.`,
      `Look at that run: ${amount} squares of gap gone ${n}'s way.`,
    ]),
    required: true,
  };
}

function finalCall(update: LiveUpdate, state: LiveState): Sentence[] {
  const r = state.result;
  const winner =
    r?.winner === "red" || r?.winner === "blue" ? state[r.winner] : null;
  const loser =
    r?.winner === "red" || r?.winner === "blue" ? state[other(r.winner)] : null;
  const how = r?.reason ? ` on ${r.reason}` : "";
  return [
    {
      text: winner
        ? `It is over at turn ${state.turn}! ${winner} wins${how} and beats ${loser}.`
        : r?.winner === "draw"
          ? `It is over at turn ${state.turn}! ${state.red} and ${state.blue} finish in a draw.`
          : `It is over at turn ${state.turn}, ${state.red} against ${state.blue}.`,
      required: true,
    },
    ...(update.swing ? [swingSentence(update, state, update.line)] : []),
  ];
}

function postgame(state: LiveState, line: number): Sentence[] {
  const r = state.result;
  const winner =
    r?.winner === "red" || r?.winner === "blue" ? state[r.winner] : null;
  const out: Sentence[] = [
    {
      text: winner
        ? `Wrap-up: ${winner} won it, ${state.red} against ${state.blue}.`
        : `Wrap-up: ${state.red} and ${state.blue} could not be split.`,
      required: true,
    },
  ];
  const facts: string[] = [];
  if (state.biggestSwing)
    facts.push(
      `The biggest swing was ${state[state.biggestSwing.side]} moving the gap ${state.biggestSwing.amount} squares at turn ${state.biggestSwing.turn}.`,
    );
  if (state.leadChanges > 0)
    facts.push(
      `The lead changed hands ${state.leadChanges} time${state.leadChanges === 1 ? "" : "s"}.`,
    );
  if (state.longestLead)
    facts.push(
      `${state[state.longestLead.side]} led for ${state.longestLead.turns} turns straight.`,
    );
  if (facts.length) out.push({ text: pick(line, facts) });
  return out;
}

/** The facts since the last update, most important first. */
function playFacts(
  update: LiveUpdate,
  state: LiveState,
  line: number,
): Sentence[] {
  const out: Sentence[] = [];
  const n = (side: Side) => state[side];

  if (update.comeback) {
    const { side, behind } = update.comeback;
    out.push({
      text: pick(line, [
        `What a comeback! ${n(side)} was ${behind} squares down and now leads ${n(other(side))}.`,
        `${n(side)} has erased a ${behind}-square hole and goes ahead of ${n(other(side))}!`,
        `From ${behind} behind to in front: ${n(side)} turns it around on ${n(other(side))}!`,
      ]),
    });
  } else if (update.leadChanges.length > 0) {
    const now = update.leadChanges[update.leadChanges.length - 1].side;
    const k = update.leadChanges.length;
    out.push({
      text:
        k > 1
          ? pick(line, [
              `The lead flipped ${k} times, and ${n(now)} holds it over ${n(other(now))} now.`,
              `Back and forth, ${k} lead changes! ${n(now)} is in front of ${n(other(now))} for the moment.`,
            ])
          : pick(line, [
              `${n(now)} takes the lead from ${n(other(now))}!`,
              `New leader: ${n(now)} goes past ${n(other(now))}.`,
              `There it is, ${n(now)} moves in front of ${n(other(now))}.`,
            ]),
    });
  }

  if (update.swing) out.push(swingSentence(update, state, line));

  if (out.length < 2 && (update.flipped > 0 || update.bombs > 0)) {
    const bits: string[] = [];
    if (update.flipped > 0)
      bits.push(
        `${update.flipped} square${update.flipped === 1 ? "" : "s"} changed color`,
      );
    if (update.bombs > 0)
      bits.push(
        `${update.bombs} bomb${update.bombs === 1 ? "" : "s"} went off`,
      );
    out.push({
      text: pick(line, [
        `${bits.join(" and ")}.`,
        `On the board, ${bits.join(" and ")}.`,
      ]),
    });
  }

  const { red: gr, blue: gb } = update.gained;
  const moved = gr !== 0 || gb !== 0;
  if (out.length < 2 && moved) {
    const gapNow = state.score.red - state.score.blue;
    const then = gapText(state, update.gapThen);
    const now = gapText(state, gapNow);
    out.push({
      text: pick(line, [
        `${state.red} adds ${gr}, ${state.blue} adds ${gb}.`,
        `Since the last look, ${state.blue} grabs ${gb} and ${state.red} grabs ${gr}.`,
        then === now
          ? `Steady trade: ${state.red} plus ${gr}, ${state.blue} plus ${gb}.`
          : `It was ${then}, now ${now}, ${state.red} plus ${gr} and ${state.blue} plus ${gb}.`,
      ]),
    });
  }

  if (out.length === 0) out.push(...story(state, line));
  return out;
}

/** Nothing new: a story from the running stats. */
function story(state: LiveState, line: number): Sentence[] {
  const n = (side: Side) => state[side];
  const tales: string[] = [];
  if (state.stalled)
    tales.push(
      `${n(state.stalled.side)} has not added a square in ${state.stalled.turns} turns, and ${n(other(state.stalled.side))} can smell it.`,
    );
  if (state.momentum.red !== state.momentum.blue)
    tales.push(
      `Momentum lately: ${state.red} ${state.momentum.red}, ${state.blue} ${state.momentum.blue}.`,
    );
  if (state.longestLead)
    tales.push(
      `${n(state.longestLead.side)} has led for as long as ${state.longestLead.turns} turns straight against ${n(other(state.longestLead.side))}.`,
    );
  if (state.biggestSwing)
    tales.push(
      `The biggest swing so far is ${n(state.biggestSwing.side)}'s ${state.biggestSwing.amount}, back at turn ${state.biggestSwing.turn}.`,
    );
  tales.push(
    `${state.painted} percent of the board is painted, ${state.lastTurn - state.turn} turns to go for ${state.red} and ${state.blue}.`,
  );
  return [{ text: pick(line, tales) }];
}

function scoreSentence(state: LiveState, line: number): string {
  const { red, blue } = state;
  const r = state.score.red;
  const b = state.score.blue;
  return pick(line, [
    `Score: ${red} ${r}, ${blue} ${b}.`,
    `That makes it ${r} for ${red}, ${b} for ${blue}.`,
    `On the board: ${blue} ${b}, ${red} ${r}.`,
  ]);
}

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  const line = update.line;
  let body: Sentence[];
  switch (update.kind) {
    case "pregame":
      body = pregame(state);
      break;
    case "start":
      body = start(update, state);
      break;
    case "final":
      body = finalCall(update, state);
      break;
    case "postgame":
      body = postgame(state, line);
      break;
    default:
      body = playFacts(update, state, line).slice(0, 2);
  }

  if (update.showScore && update.kind !== "pregame")
    body.push({ text: scoreSentence(state, line), required: true });

  // Both players are always named.
  const all = body.map((s) => s.text).join(" ");
  if (!all.includes(state.red) || !all.includes(state.blue))
    body.push({
      text: `${state.red} against ${state.blue}, turn ${state.turn}.`,
      required: true,
    });

  // At most MAX_WORDS words with the tag: drop optional sentences from the end.
  const tag = ENERGY_TAGS[update.energy];
  const size = () =>
    wordCount(tag) + body.reduce((s, x) => s + wordCount(x.text), 0);
  for (let i = body.length - 1; i >= 0 && size() > MAX_WORDS; i--)
    if (!body[i].required) body.splice(i, 1);

  return `${tag} ${body.map((s) => s.text).join(" ")}`;
}

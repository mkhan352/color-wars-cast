// @vitest-environment node
import { describe, expect, it } from "vitest";
import { describeUpdate } from "@/lib/cast/describe";
import {
  ENERGY_TAGS,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
} from "@/lib/cast/events";
import { sampleGameData } from "@/lib/cast/game";
import { fakeGame } from "./helpers/game";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const opening = (s: string) =>
  s
    .replace(/^\[[^\]]*\]\s*/, "")
    .split(/\s+/)
    .slice(0, 3)
    .join(" ");
const SPOILER = /\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i;

/** Every update of a whole game, as the app sends them, every ~80 turns. */
function broadcast() {
  const game = sampleGameData();
  const last = game.turns.length - 1;
  const out: {
    kind: string;
    text: string;
    showScore: boolean;
    score: string[];
  }[] = [];
  let line = 1;
  const push = (u: ReturnType<typeof summarizeSince>, i: number) => {
    const state = stateAt(game, i);
    out.push({
      kind: u.kind,
      text: describeUpdate(u, state),
      showScore: u.showScore,
      score: [String(state.score.red), String(state.score.blue)],
    });
  };
  push(pregameUpdate(game), 0);
  let from = 0;
  for (let to = 0; to < last; to = Math.min(last, to + 80)) {
    push(summarizeSince(game, from, to, ++line), to);
    from = to;
  }
  push(summarizeSince(game, from, last, ++line), last);
  push(postgameUpdate(game, ++line), last);
  return { game, out };
}

describe("describeUpdate on the real sample game", () => {
  const { game, out } = broadcast();

  it("starts every update with its tag, names both players and stays short", () => {
    for (const u of out) {
      expect(
        Object.values(ENERGY_TAGS).some((t) => u.text.startsWith(t + " ")),
      ).toBe(true);
      expect(u.text).toContain(game.red);
      expect(u.text).toContain(game.blue);
      expect(words(u.text)).toBeLessThanOrEqual(60);
      expect(u.text.replace(/^\[[^\]]*\]/, "")).not.toMatch(/[{}[\]]/);
      if (u.showScore) for (const s of u.score) expect(u.text).toContain(s);
    }
  });

  it("never gives the result before the final", () => {
    for (const u of out.filter(
      (u) => u.kind !== "final" && u.kind !== "postgame",
    ))
      expect(u.text).not.toMatch(SPOILER);
    expect(out.at(-2)!.kind).toBe("final");
    expect(out.at(-2)!.text).toMatch(/over/);
  });

  it("never starts two lines in a row the same way", () => {
    for (let i = 1; i < out.length; i++)
      expect(opening(out[i].text)).not.toBe(opening(out[i - 1].text));
  });
});

describe("describeUpdate in quiet stretches", () => {
  it("tells a story from the running stats when nothing changed", () => {
    // Red grows, then nobody moves for 60 turns.
    const scores: [number, number][] = [];
    for (let i = 0; i < 40; i++) scores.push([5 + i, 5]);
    for (let i = 0; i < 61; i++) scores.push([44, 5]);
    const game = fakeGame(scores);
    const text = describeUpdate(
      summarizeSince(game, 99, 99, 4),
      stateAt(game, 99),
    );
    expect(
      text.startsWith(ENERGY_TAGS.EXCITED) || text.startsWith(ENERGY_TAGS.CALM),
    ).toBe(true);
    expect(text).toMatch(/turns|percent|Momentum/);
  });

  it("gives the swing amount", () => {
    const scores: [number, number][] = [];
    for (let i = 0; i < 30; i++) scores.push([5 + i, 5 + i]);
    for (let i = 0; i < 15; i++) scores.push([35 + i * 3, 35]);
    scores.push([80, 35]);
    const game = fakeGame(scores);
    const u = summarizeSince(game, 29, 44, 5);
    expect(u.swing).not.toBeNull();
    expect(describeUpdate(u, stateAt(game, 44))).toContain(
      String(u.swing!.amount),
    );
  });
});

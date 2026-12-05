// @vitest-environment node
// traceLine() with a fake Langfuse: no keys, no network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveCost, liveTokens, type LiveUsageCounts } from "@/lib/ai/pricing";
import type { TracedLine } from "@/lib/live/report";

type Call = {
  name: string;
  attributes: Record<string, unknown>;
  options: Record<string, unknown>;
  trace: Record<string, unknown> | null;
  endedAt?: Date;
};

const calls: Call[] = [];
let current: Record<string, unknown> | null = null;

vi.mock("@langfuse/tracing", () => ({
  propagateAttributes: <T>(params: Record<string, unknown>, fn: () => T): T => {
    current = params;
    try {
      return fn();
    } finally {
      current = null;
    }
  },
  startObservation: (
    name: string,
    attributes: Record<string, unknown>,
    options: Record<string, unknown>,
  ) => {
    const call: Call = { name, attributes, options, trace: current };
    calls.push(call);
    return { end: (at: Date) => (call.endedAt = at) };
  },
}));

vi.mock("@/lib/ai/langfuse", () => ({
  isLangfuseConfigured: () => Boolean(process.env.LANGFUSE_PUBLIC_KEY),
  traceParent: async (id: string) => ({
    traceId: `trace-${id}`,
    spanId: "root",
    traceFlags: 1,
  }),
}));

const { traceLine } = await import("@/lib/cast/trace");

const usage: LiveUsageCounts = {
  promptTokenCount: 520,
  responseTokenCount: 150,
  promptTokensDetails: [
    { modality: "TEXT", tokenCount: 320 },
    { modality: "AUDIO", tokenCount: 200 },
  ],
  responseTokensDetails: [{ modality: "AUDIO", tokenCount: 150 }],
};

function line(broadcastId: string, n: number, firstAudio = true): TracedLine {
  return {
    broadcastId,
    gameId: "r01-s01",
    line: n,
    kind: "play",
    energy: "HUGE",
    update: "[HUGE MOMENT, go wild] Bot 1 and Bot 2.",
    transcript: "What a swing!",
    usage,
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: firstAudio ? "2026-12-01T10:00:00.900Z" : null,
    endedAt: "2026-12-01T10:00:05.000Z",
    latencyMs: firstAudio ? 900 : null,
    audioSeconds: 4,
    model: "gemini-3.8-live",
    voice: "Puck",
    persona: "Dash",
    tokens: liveTokens(usage),
    cost: liveCost(usage),
  };
}

beforeEach(() => {
  calls.length = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("traceLine", () => {
  it("sends nothing without Langfuse keys", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    await traceLine(line("b-1", 1));
    expect(calls).toHaveLength(0);
  });

  it("sends one commentary-line generation per line, in the broadcast's trace", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
    await traceLine(line("b-1", 2));
    await traceLine(line("b-1", 3));
    await traceLine(line("b-2", 1));
    expect(calls).toHaveLength(3);

    const [a, b, c] = calls;
    expect(a.name).toBe("commentary-line");
    expect(a.options.asType).toBe("generation");
    expect(a.trace).toEqual({ sessionId: "b-1", traceName: "broadcast" });
    const parent = (x: Call) =>
      (x.options.parentSpanContext as { traceId: string }).traceId;
    expect(parent(b)).toBe(parent(a));
    expect(parent(c)).not.toBe(parent(a));

    expect(a.attributes).toMatchObject({
      model: "gemini-3.8-live",
      input: "[HUGE MOMENT, go wild] Bot 1 and Bot 2.",
      output: "What a swing!",
      usageDetails: liveTokens(usage),
      costDetails: liveCost(usage),
      metadata: {
        gameId: "r01-s01",
        line: 2,
        energy: "HUGE",
        persona: "Dash",
        voice: "Puck",
        latencyMs: 900,
        audioSeconds: 4,
      },
    });
    const start = (a.options.startTime as Date).getTime();
    const first = (a.attributes.completionStartTime as Date).getTime();
    expect(first - start, "latency").toBe(900);
    expect(a.endedAt?.toISOString()).toBe("2026-12-01T10:00:05.000Z");
  });

  it("leaves out completionStartTime when no audio came", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
    await traceLine(line("b-3", 1, false));
    expect(calls[0].attributes).not.toHaveProperty("completionStartTime");
  });
});

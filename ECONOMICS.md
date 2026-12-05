# Color Wars Cast: economics

All numbers come from my own Langfuse runs on 2026-12-05. Prices are the
`gemini-3.8-live` list prices in `lib/ai/pricing.ts`, the same ones sent to
Langfuse as `costDetails`.

## 1. What one viewer costs

Where the numbers come from: Langfuse project `color-wars-cast` (US cloud), session (broadcast) ids `9d9b7e82-829a-49db-875b-4134b90284af` (Puck) and `02551325-9763-4f49-afeb-45df32242686` (Fenrir).
Game: `r01-s01` (red `Bot 4` vs blue `Bot 1`). Voice: `Puck`. Persona: `Dash`.

| Number | Value | Where I found it |
| --- | --- | --- |
| Lines in the broadcast | 17 | Langfuse: generations in the trace |
| Cost per line (average) | $0.0112 | Langfuse: trace cost / lines ($0.1905 / 17) |
| Cost per game (one 2-minute broadcast) | $0.1905 | Langfuse: the trace's total cost |
| Latency (update to first audio, average) | 859 ms | Langfuse: the generations' latency (time to first token) |
| Audio seconds per game | 165.3 s | Langfuse metadata `audioSeconds`, summed |
| Cost per viewer-hour | $4.02 | $0.1905 x (60 / 2.84 minutes, first line to last line) |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
Audio in, by far: $0.113 of the $0.19 game (59%). The model hears its own past lines again as input on every turn, so the first line cost $0.0075 and the last line cost $0.0185, about 2.5 times more. Audio out was $0.051 (27%), text in $0.017 and thinking $0.009.

## 2. Two voices or two personas

I compared: the voices Puck and Fenrir, same persona (Dash), on the same game (`r01-s01`).

| | Option A: Puck | Option B: Fenrir |
| --- | --- | --- |
| Cost per game | $0.1905 | $0.1833 |
| Cost per line | $0.0112 | $0.0102 |
| Audio seconds per game | 165.3 | 149.7 |
| Latency (average) | 859 ms | 829 ms |
| Which sounded better, and why | Better: my pick. Upbeat, and it fits Dash's enthusiastic style | Good, but I liked Puck more |

Which is cheaper? Which is better? Is the better one worth its cost?
Fenrir is about 4% cheaper per game, because it talked about 16 seconds less (shorter lines, so less audio out and less audio heard back as input). The two are within 30 ms on latency. Puck sounded better to me, so I use Puck. It costs about $0.007 more per game, which is worth it: my margin at the price below already uses Puck's cost and stays above 60%.

## 3. My price

Model (pick one): **per viewer**, a 10-game pass.

| | Value |
| --- | --- |
| Price | $4.99 per 10-game pass |
| Cost to serve that unit | $1.91 (10 x $0.1905 per game, Puck) |
| Gross margin = (price - cost) / price | 61.8% ((4.99 - 1.91) / 4.99) |

How I worked out the cost of one unit:
Each game is one live session, so the cost of a game does not depend on how many games a viewer watched before. 10 games x $0.1905 = $1.91. That is about 28 minutes of watching, or $4.02 a viewer-hour.

Why a customer would pay this price:
About 50 cents a game is less than a coffee, and the commentator turns a silent 1,160-turn replay into something you can follow without studying the board. A pass, not a subscription, means a heavy viewer pays for every game they watch, so no viewer can cost me more than they pay.

What a viewer sees on the pricing page:
> Every replay comes with Dash, a live AI commentator who calls the game as it happens. Get 10 games for $4.99, about 50 cents a game, with no subscription.

## 4. One residual risk

The cost of a line grows as a broadcast goes on, because the model hears all its earlier audio again as input (in my Puck run the last line cost 2.5 times the first). A longer game, a chattier persona or a viewer who pauses and resumes could cost well over $0.19, and the margin would shrink. To control it, I would cap the lines per game, or start a fresh live session halfway through so the input audio resets, and watch the cost per game in Langfuse every week.

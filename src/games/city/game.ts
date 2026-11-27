export const alphabet = [..."აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ"];
export const reactionEmojis = ["😂", "👏", "🤔"] as const;
export type Reaction = (typeof reactionEmojis)[number];
export const timerOptions = [0, 30, 60, 90] as const;
export type Player = { id: string; name: string; online?: boolean };
export type Round = {
  letter: string;
  answers: Record<string, string[]>;
  scores: Record<string, (number | null)[]>;
  stoppedBy?: string;
  deadline?: number;
  stopReason?: "player" | "timer";
  reactions?: Record<string, Record<string, Reaction>>;
};
export type Game = {
  managed?: boolean;
  code: string;
  host: string;
  categories: string[];
  players: Player[];
  phase: "lobby" | "ready" | "playing" | "review" | "finished";
  rounds: Round[];
  used: string[];
  timerSeconds?: number;
  expiresAt?: number;
};
export function total(game: Game, id: string, round?: number) {
  return game.rounds.reduce(
    (n, r, i) =>
      n +
      (round === undefined || round === i
        ? (r.scores[id] || []).reduce<number>((s, v) => s + (v || 0), 0)
        : 0),
    0,
  );
}
export function complete(r: Round, id: string, count: number) {
  return Array.from(
    { length: count },
    (_, i) => (r.answers[id]?.[i] || "").trim().length > 0,
  ).every(Boolean);
}
export function reviewed(g: Game) {
  const r = g.rounds.at(-1);
  return (
    !!r &&
    g.players.every(
      (p) =>
        r.scores[p.id]?.length === g.categories.length &&
        r.scores[p.id].every((s) => s !== null),
    )
  );
}
export function winners(g: Game, round?: number) {
  const max = Math.max(...g.players.map((p) => total(g, p.id, round)));
  return g.players.filter((p) => total(g, p.id, round) === max);
}

export function closeRound(
  g: Game,
  reason: "player" | "timer",
  player?: string,
) {
  const r = g.rounds.at(-1);
  if (g.phase !== "playing" || !r) return false;
  g.phase = "review";
  r.stopReason = reason;
  r.stoppedBy = player;
  for (const p of g.players)
    r.scores[p.id] = g.categories.map((_, i) =>
      r.answers[p.id]?.[i]?.trim() ? null : 0,
    );
  return true;
}
export function roundExpired(g: Game, now = Date.now()) {
  const deadline = g.rounds.at(-1)?.deadline;
  return g.phase === "playing" && deadline !== undefined && now >= deadline;
}

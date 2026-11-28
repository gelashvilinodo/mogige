export type Player = {
  id: string;
  name: string;
  ready: boolean;
  online?: boolean;
  offlineAt?: number;
};
export type Guess = {
  id: string;
  player: string;
  text: string;
  status: "pending" | "scored" | "invalid" | "failed";
  score?: number;
  at: number;
  message?: string;
};
export type Round = {
  id: string;
  setter: string;
  word?: string;
  checking?: boolean;
  checkId?: string;
  guesses: Guess[];
  progress?: Record<string, { best: number; attempts: number }>;
  winner?: string;
  endedAt?: number;
  reason?: "guessed" | "skip" | "finish";
  startedAt?: number;
};
export type Game = {
  managed?: boolean;
  code: string;
  host: string;
  players: Player[];
  phase: "lobby" | "choosing" | "playing" | "review" | "finished";
  rounds: Round[];
  expiresAt: number;
  hostMissingAt?: number;
  version: number;
};
export function points(g: Game, id: string) {
  return g.rounds.filter((r) => r.winner === id).length;
}
export function best(r: Round | undefined, id: string) {
  return Math.max(
    0,
    ...(r?.guesses
      .filter((x) => x.player === id && x.status === "scored")
      .map((x) => x.score || 0) || []),
  );
}
export function tries(g: Game, id: string) {
  return g.rounds.reduce(
    (sum, r) =>
      sum +
      r.guesses.filter((x) => x.player === id && x.status === "scored").length,
    0,
  );
}
export function normalizeWord(value: unknown): string {
  if (typeof value !== "string") throw Error("ჩაწერე ერთი ქართული სიტყვა");
  const word = value.trim().normalize("NFC").toLocaleLowerCase("ka-GE");
  if (!/^[ა-ჰ]{2,32}$/.test(word))
    throw Error("ჩაწერე ერთი ქართული სიტყვა, 2–32 ასოთი, საწყისი ფორმით");
  return word;
}
export function heat(score: number) {
  return score === 100
    ? "გამოიცანი!"
    : score >= 85
      ? "ძალიან ახლოს ხარ!"
      : score >= 65
        ? "ახლოს ხარ"
        : score >= 40
          ? "თბება"
          : score >= 15
            ? "ჯერ შორს ხარ"
            : "ცივა";
}
/** 0 = freezing … 5 = burning, 6 = exact. Drives colours in the UI. */
export function heatLevel(score: number) {
  return score === 100
    ? 6
    : score >= 85
      ? 5
      : score >= 65
        ? 4
        : score >= 40
          ? 3
          : score >= 15
            ? 2
            : score > 0
              ? 1
              : 0;
}
export function makeRound(setter: string): Round {
  return { id: crypto.randomUUID(), setter, guesses: [] };
}

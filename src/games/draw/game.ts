import type { Category, Difficulty } from "../../word-labels";
export type Mode = "individual" | "teams";
export type TurnOrder = "rotation" | "winner";
export type Settings = {
  mode: Mode;
  turnOrder: TurnOrder;
  seconds: number;
  difficulty: Difficulty | "all";
  category: Category | "all";
  first?: string;
};
export const defaultSettings: Settings = {
  mode: "individual",
  turnOrder: "rotation",
  seconds: 60,
  difficulty: "all",
  category: "all",
};
export type Player = {
  id: string;
  name: string;
  ready: boolean;
  team?: string;
  online?: boolean;
  offlineAt?: number;
};
export type Team = { id: string; name: string };
export type Round = {
  id: string;
  drawer: string;
  team?: string;
  word?: string;
  wordId?: string;
  wordChanges?: number;
  deadline?: number;
  startedAt?: number;
  endedAt?: number;
  winner?: string;
  reason?: "guessed" | "timer" | "skip" | "finish";
};
export type Game = {
  managed?: boolean;
  code: string;
  host: string;
  settings: Settings;
  players: Player[];
  teams: Team[];
  phase: "lobby" | "ready" | "playing" | "review" | "finished";
  rounds: Round[];
  used: string[];
  teamTurns: Record<string, number>;
  expiresAt: number;
  hostMissingAt?: number;
  version: number;
};
export type Point = [number, number];
export type Stroke = {
  id: string;
  points: Point[];
  seq: number;
  ended?: boolean;
};
export type Board = {
  round: string;
  revision: number;
  epoch?: number;
  strokes: Stroke[];
  points: number;
};
export type PublicGame = Omit<Game, "used">;
export function score(g: PublicGame, id: string) {
  return (
    guessed(g, id) -
    (g.settings.mode === "individual" ? wordChanges(g, id) * 0.5 : 0)
  );
}
export function guessed(g: PublicGame, id: string) {
  return g.rounds.filter((r) => r.winner === id).length;
}
export function wordChanges(g: PublicGame, id: string) {
  return g.rounds
    .filter((r) => r.drawer === id)
    .reduce((sum, r) => sum + (r.wordChanges || 0), 0);
}
export function formatScore(value: number) {
  return new Intl.NumberFormat("ka-GE", { maximumFractionDigits: 1 }).format(
    value,
  );
}
export function teamScore(g: PublicGame, id: string) {
  return (
    g.rounds.filter((r) => r.team === id && r.winner).length -
    g.rounds
      .filter((r) => r.team === id)
      .reduce((sum, r) => sum + (r.wordChanges || 0), 0) *
      0.5
  );
}
export function drawn(g: PublicGame, id: string) {
  return g.rounds.filter((r) => r.drawer === id && r.startedAt).length;
}
export function minimum(g: Pick<Game, "settings">) {
  return g.settings.mode === "teams" ? 4 : 3;
}
export function nextDrawer(g: PublicGame): Player | undefined {
  const last = g.rounds.at(-1);
  if (g.settings.mode === "individual") {
    if (!last)
      return g.players.find((p) => p.id === g.settings.first) || g.players[0];
    if (g.settings.turnOrder === "winner" && last.winner)
      return g.players.find((p) => p.id === last.winner);
    return g.players[
      (g.players.findIndex((p) => p.id === last.drawer) + 1) % g.players.length
    ];
  }
  const index = last
    ? (g.teams.findIndex((t) => t.id === last.team) + 1) % g.teams.length
    : 0;
  const team = g.teams[index];
  if (!team) return;
  const members = g.players.filter((p) => p.team === team.id);
  return members[(g.teamTurns[team.id] || 0) % members.length];
}
export function canSeeWord(g: PublicGame, id: string) {
  const r = g.rounds.at(-1);
  return (
    !!r &&
    (g.phase === "review" ||
      g.phase === "finished" ||
      r.drawer === id ||
      (g.settings.mode === "teams" &&
        g.players.find((p) => p.id === id)?.team !== r.team))
  );
}
export function eligibleWinners(g: PublicGame) {
  const r = g.rounds.at(-1);
  return g.players.filter(
    (p) =>
      p.id !== r?.drawer &&
      (g.settings.mode === "individual" || p.team === r?.team),
  );
}
export function newBoard(round = ""): Board {
  return { round, revision: 0, strokes: [], points: 0 };
}

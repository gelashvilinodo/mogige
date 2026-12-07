// Shared rules for ჩამოხრჩობანა. The server is authoritative; the client uses
// the same helpers only to render what the server already decided.
export const alphabet = [..."აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ"];
/** Head, body, arm, arm, leg, leg — and the seventh miss drops the body. */
export const maxMisses = 7;
export const turnOptions = [0, 15, 30] as const;
export const minimumPlayers = 3;
export type Settings = {
  /** Seconds per letter turn; 0 means no timer. */
  seconds: (typeof turnOptions)[number];
  /** Who picks the first word. Defaults to the host. */
  first?: string;
};
export const defaultSettings: Settings = { seconds: 0 };
export type Player = {
  id: string;
  name: string;
  ready?: boolean;
  online?: boolean;
  offlineAt?: number;
};
export type Move = {
  player: string;
  at: number;
  /** A single letter pick. */
  letter?: string;
  /** A full-word attempt. */
  word?: string;
  hit: boolean;
  /** The turn timed out or the player was offline. */
  skipped?: boolean;
};
export type Out = "hanged" | "wrong-word";
export type Round = {
  id: string;
  chooser: string;
  /** Hidden from guessers until the round ends. */
  word?: string;
  /** One entry per character: a revealed letter, " " for a gap, or null. */
  mask: (string | null)[];
  letters: string[];
  misses: Record<string, number>;
  out: Record<string, Out>;
  moves: Move[];
  turn?: string;
  /** When the current turn began; offline players are skipped 15s later. */
  turnAt?: number;
  deadline?: number;
  startedAt?: number;
  endedAt?: number;
  winner?: string;
  reason?: "letters" | "word" | "hanged" | "skip";
};
export type Game = {
  managed?: boolean;
  code: string;
  host: string;
  settings: Settings;
  players: Player[];
  phase: "lobby" | "choosing" | "playing" | "review" | "finished";
  rounds: Round[];
  expiresAt: number;
  hostMissingAt?: number;
  version: number;
};
export function normalizeWord(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("ka");
}
export function validWord(value: string) {
  return (
    /^[ა-ჰ]+( [ა-ჰ]+)*$/.test(value) &&
    value.replace(/ /g, "").length >= 2 &&
    value.length <= 30
  );
}
export function maskOf(word: string, letters: string[]) {
  return [...word].map((c) =>
    c === " " ? " " : letters.includes(c) ? c : null,
  );
}
export function score(g: Pick<Game, "rounds">, id: string) {
  return g.rounds.filter((r) => r.winner === id).length;
}
export function guessers(g: Pick<Game, "players">, r: Pick<Round, "chooser">) {
  return g.players.filter((p) => p.id !== r.chooser);
}
export function alive(
  g: Pick<Game, "players">,
  r: Pick<Round, "chooser" | "out">,
) {
  return guessers(g, r).filter((p) => !r.out[p.id]);
}
/** The next guesser still in the round, cyclically after `after`. */
export function nextTurn(
  g: Pick<Game, "players">,
  r: Pick<Round, "chooser" | "out">,
  after?: string,
) {
  const list = g.players,
    start = Math.max(
      0,
      list.findIndex((p) => p.id === (after ?? r.chooser)),
    );
  for (let i = 1; i <= list.length; i++) {
    const p = list[(start + i) % list.length];
    if (p.id !== r.chooser && !r.out[p.id]) return p.id;
  }
  return undefined;
}
/** Winner of a guessed round picks next; otherwise the choice rotates. */
export function nextChooser(g: Pick<Game, "players" | "rounds" | "settings" | "host">) {
  const last = g.rounds.at(-1);
  if (!last)
    return (
      g.players.find((p) => p.id === g.settings.first)?.id ??
      g.players.find((p) => p.id === g.host)?.id ??
      g.players[0]?.id
    );
  if (last.winner && last.winner !== last.chooser) return last.winner;
  const i = g.players.findIndex((p) => p.id === last.chooser);
  return g.players[(i + 1) % g.players.length]?.id;
}

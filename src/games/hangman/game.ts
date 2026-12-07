// Shared rules for ჩამოხრჩობანა. The server is authoritative; the client uses
// the same helpers only to render what the server already decided.
export const alphabet = [..."აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ"];
/**
 * One shared drawing per round: every wrong letter, whoever said it, adds a
 * part — head, body, arm, arm, leg, leg — and the seventh drops the body.
 */
export const maxMisses = 7;
export const turnOptions = [0, 15, 30] as const;
export const minimumPlayers = 3;
/** Harder means longer words. Every word has at least 6 letters. */
export const difficulties = {
  easy: { name: "მარტივი", min: 6, max: 7 },
  medium: { name: "საშუალო", min: 8, max: 9 },
  hard: { name: "რთული", min: 10, max: 30 },
} as const;
export type Difficulty = keyof typeof difficulties;
export type Settings = {
  /** Seconds per letter turn; 0 means no timer. */
  seconds: (typeof turnOptions)[number];
  /** Word length band for suggestions and the chooser's own word. */
  difficulty?: Difficulty;
  /** Who picks the first word. Defaults to the host. */
  first?: string;
};
export const defaultSettings: Settings = { seconds: 0, difficulty: "medium" };
export function band(s: Settings) {
  return difficulties[s.difficulty ?? "medium"];
}
export function lengthLabel(s: Settings) {
  const b = band(s);
  return b.max >= 30 ? `${b.min}+ ასო` : `${b.min}–${b.max} ასო`;
}
/** A word the chooser may pick under the current difficulty. */
export function validChoice(value: string, s: Settings) {
  const b = band(s);
  return validWord(value) && value.length >= b.min && value.length <= b.max;
}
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
/** Only a wrong full word knocks a single player out of a round. */
export type Out = "wrong-word";
export type Round = {
  id: string;
  chooser: string;
  /** Hidden from guessers until the round ends. */
  word?: string;
  /** One entry per letter: the letter once revealed, otherwise null. */
  mask: (string | null)[];
  letters: string[];
  /** Wrong letters per player; their sum is the shared drawing. */
  misses: Record<string, number>;
  /** Guessers in turn order for this round; it changes every round. */
  order?: string[];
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
  return value.trim().toLocaleLowerCase("ka");
}
/** One word only: Georgian letters, no spaces, 2–30 letters. */
export function validWord(value: string) {
  return /^[ა-ჰ]{2,30}$/.test(value);
}
export function maskOf(word: string, letters: string[]) {
  return [...word].map((c) => (letters.includes(c) ? c : null));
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
/** Wrong letters so far — the shared drawing. */
export function totalMisses(r: Pick<Round, "misses">) {
  return Object.values(r.misses).reduce((a, b) => a + b, 0);
}
/** This round's guessers in turn order; late joiners go last. */
export function turnOrder(
  g: Pick<Game, "players">,
  r: Pick<Round, "chooser" | "order">,
) {
  const ids = guessers(g, r).map((p) => p.id),
    ordered = (r.order ?? []).filter((id) => ids.includes(id));
  return [...ordered, ...ids.filter((id) => !ordered.includes(id))];
}
/** The next guesser still in the round, cyclically after `after`. */
export function nextTurn(
  g: Pick<Game, "players">,
  r: Pick<Round, "chooser" | "out" | "order">,
  after?: string,
) {
  const list = turnOrder(g, r),
    start = after === undefined ? -1 : list.indexOf(after);
  for (let i = 1; i <= list.length; i++) {
    const id = list[(start + i + list.length) % list.length];
    if (!r.out[id]) return id;
  }
  return undefined;
}
/**
 * A fresh turn order: whoever went first longest ago (or never) starts, and
 * the rest follow around the table. Rotates who gets to guess early.
 */
export function roundOrder(
  g: Pick<Game, "players" | "rounds">,
  chooser: string,
) {
  const ids = g.players.filter((p) => p.id !== chooser).map((p) => p.id);
  if (!ids.length) return [];
  const lastFirst = (id: string) => {
    for (let i = g.rounds.length - 1; i >= 0; i--)
      if (g.rounds[i].order?.[0] === id) return i;
    return -1;
  };
  let start = 0;
  ids.forEach((id, i) => {
    if (lastFirst(id) < lastFirst(ids[start])) start = i;
  });
  return [...ids.slice(start), ...ids.slice(0, start)];
}
/**
 * The round's winner picks next: a guesser who found the word, or the chooser
 * again when the drawing was finished. A cancelled round rotates the choice.
 */
export function nextChooser(g: Pick<Game, "players" | "rounds" | "settings" | "host">) {
  const last = g.rounds.at(-1);
  if (!last)
    return (
      g.players.find((p) => p.id === g.settings.first)?.id ??
      g.players.find((p) => p.id === g.host)?.id ??
      g.players[0]?.id
    );
  if (last.winner && g.players.some((p) => p.id === last.winner))
    return last.winner;
  const i = g.players.findIndex((p) => p.id === last.chooser);
  return g.players[(i + 1) % g.players.length]?.id;
}

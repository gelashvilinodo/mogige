// Shared rules for სპეც მისია. The server is authoritative; the client uses
// the same helpers only to render what the server already decided.
//
// Everyone gets a secret mission at once: make someone say, do or bring
// something. The talking happens live or on a call; the app hands out
// missions, keeps time, and keeps score on trust — with a protest vote and a
// "I know your mission!" catch to keep it honest.
export type Kind = "say" | "do" | "bring";
export const kinds: Record<Kind, { name: string; points: number }> = {
  say: { name: "ათქმევინე", points: 1 },
  do: { name: "გააკეთებინე", points: 2 },
  bring: { name: "მოატანინე", points: 3 },
};
/** Harder levels mix in "do" and then "bring" missions (weights in %). */
export const difficulties = {
  easy: { name: "მარტივი", mix: { say: 100, do: 0, bring: 0 } },
  medium: { name: "საშუალო", mix: { say: 50, do: 50, bring: 0 } },
  hard: { name: "რთული", mix: { say: 40, do: 35, bring: 25 } },
} as const;
export type Difficulty = keyof typeof difficulties;
export const minuteOptions = [1, 3, 5, 10, 15, 20, 30] as const;
export const modes = {
  endless: {
    name: "ახალი მისია მაშინვე",
    hint: "შესრულების შემდეგ მაშინვე ახალს იღებ — რაუნდი დრომდე გრძელდება.",
  },
  single: {
    name: "ერთი მისია რაუნდში",
    hint: "ყველას ერთი მისია აქვს. რაუნდი მთავრდება, როცა ყველა დაასრულებს ან დრო ამოიწურება.",
  },
} as const;
export type Mode = keyof typeof modes;
export const minimumPlayers = 3;
/** Penalties and bonuses besides the mission points. */
export const victimPenalty = 1,
  swapCost = 0.5,
  catchPoints = 1;
/** The victim may protest this long after a claim. */
export const protestWindowMs = 60000;
/** Others vote this long on a protest. */
export const voteMs = 20000;
/** A catch the target never answers is dropped after this long. */
export const catchMs = 60000;
export type Settings = {
  minutes: (typeof minuteOptions)[number];
  difficulty: Difficulty;
  mode: Mode;
};
export const defaultSettings: Settings = {
  minutes: 5,
  difficulty: "medium",
  mode: "endless",
};
export type Player = {
  id: string;
  name: string;
  ready?: boolean;
  online?: boolean;
  offlineAt?: number;
};
export type Task = {
  id: string;
  player: string;
  /** Kind and text are hidden from everyone else while the task is live. */
  kind?: Kind;
  text?: string;
  at: number;
  status: "active" | "done" | "caught" | "swapped" | "expired";
  endedAt?: number;
};
export type Protest = {
  at: number;
  deadline: number;
  /** true: "they did it", false: "they didn't". */
  votes: Record<string, boolean>;
  voters: string[];
  result?: "kept" | "overturned";
};
export type Claim = {
  id: string;
  task: string;
  agent: string;
  victim: string;
  kind: Kind;
  text: string;
  at: number;
  protest?: Protest;
};
export type Catch = {
  id: string;
  catcher: string;
  target: string;
  task: string;
  at: number;
  result?: "right" | "wrong" | "dropped";
  /** The caught mission, shown once the target confirms. */
  text?: string;
};
export type Round = {
  id: string;
  startedAt: number;
  deadline: number;
  endedAt?: number;
  tasks: Task[];
  claims: Claim[];
  catches: Catch[];
};
export type Game = {
  managed?: boolean;
  code: string;
  host: string;
  settings: Settings;
  players: Player[];
  phase: "lobby" | "playing" | "review" | "finished";
  rounds: Round[];
  expiresAt: number;
  hostMissingAt?: number;
  version: number;
};
export function activeTask(r: Pick<Round, "tasks">, id: string) {
  return r.tasks.find((t) => t.player === id && t.status === "active");
}
/** A claim counts unless a protest vote overturned it. */
export function counts(c: Claim) {
  return c.protest?.result !== "overturned";
}
/** Points from one round, by player. */
export function roundScore(r: Round, id: string) {
  let s = 0;
  for (const c of r.claims)
    if (counts(c)) {
      if (c.agent === id) s += kinds[c.kind].points;
      if (c.victim === id) s -= victimPenalty;
    }
  for (const c of r.catches)
    if (c.catcher === id)
      s += c.result === "right" ? catchPoints : c.result === "wrong" ? -catchPoints : 0;
  s -= r.tasks.filter((t) => t.player === id && t.status === "swapped").length * swapCost;
  return s;
}
export function score(g: Pick<Game, "rounds">, id: string) {
  return g.rounds.reduce((s, r) => s + roundScore(r, id), 0);
}
/** "2.5", "−1", "0" — Georgian-friendly score text. */
export function formatScore(n: number) {
  const v = Math.round(n * 10) / 10;
  return (v < 0 ? "−" : "") + String(Math.abs(v));
}

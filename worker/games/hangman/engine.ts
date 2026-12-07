import {
  alphabet,
  alive,
  defaultSettings,
  difficulties,
  lengthLabel,
  validChoice,
  maskOf,
  maxMisses,
  minimumPlayers,
  nextChooser,
  nextTurn,
  roundOrder,
  totalMisses,
  normalizeWord,
  turnOptions,
  validWord,
  type Game,
  type Round,
  type Settings,
} from "../../../src/games/hangman/game";
const offlineSkipMs = 15000;
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function settings(input: unknown, players: Game["players"]): Settings {
  ensure(!!input && typeof input === "object", "აირჩიე პარამეტრები");
  const s = input as Settings;
  ensure(
    (turnOptions as readonly number[]).includes(s.seconds),
    "აირჩიე ჯერის დრო",
  );
  ensure(
    s.difficulty === undefined || s.difficulty in difficulties,
    "აირჩიე სირთულე",
  );
  ensure(
    s.first === undefined || players.some((p) => p.id === s.first),
    "აირჩიე, ვინ ჩაიფიქრებს პირველ სიტყვას",
  );
  return {
    seconds: s.seconds,
    difficulty: s.difficulty ?? "medium",
    ...(s.first ? { first: s.first } : {}),
  };
}
export function createGame(code: string, id: string, name: string): Game {
  return {
    code,
    host: id,
    settings: { ...defaultSettings },
    players: [{ id, name }],
    phase: "lobby",
    rounds: [],
    expiresAt: Date.now() + 86400000,
    version: 0,
  };
}
function newRound(chooser: string): Round {
  return {
    id: crypto.randomUUID(),
    chooser,
    mask: [],
    letters: [],
    misses: {},
    out: {},
    moves: [],
  };
}
/** Hand the turn on to the next guesser after `after`. */
function giveTurn(g: Game, r: Round, after: string | undefined, now: number) {
  setTurn(g, r, nextTurn(g, r, after), now);
}
function setTurn(g: Game, r: Round, id: string | undefined, now: number) {
  r.turn = id;
  r.turnAt = now;
  if (g.settings.seconds) r.deadline = now + g.settings.seconds * 1000;
  else delete r.deadline;
}
function endRound(
  g: Game,
  r: Round,
  winner: string | undefined,
  reason: NonNullable<Round["reason"]>,
  now: number,
) {
  if (winner) r.winner = winner;
  r.reason = reason;
  r.endedAt = now;
  if (r.word) r.mask = [...r.word];
  delete r.turn;
  delete r.turnAt;
  delete r.deadline;
  g.phase = "review";
}
/** After someone drops out: end the round if no guesser is left. */
function settle(g: Game, r: Round, after: string, now: number) {
  if (!alive(g, r).length) endRound(g, r, r.chooser, "hanged", now);
  else if (r.turn === after || !r.turn || r.out[r.turn])
    giveTurn(g, r, after, now);
}
type Command = { type: string; [key: string]: unknown };
export function command(
  g: Game,
  id: string,
  b: Command,
  online: Set<string>,
  now = Date.now(),
) {
  const host = g.host === id,
    r = g.rounds.at(-1);
  ensure(
    g.players.some((p) => p.id === id),
    "ხელახლა შემოდი ოთახში",
  );
  // Stale clicks from an older round must never act on the new one.
  if (["word", "letter", "solve", "pass-choice"].includes(b.type))
    ensure(r && b.round === r.id, "რაუნდი უკვე შეიცვალა");
  switch (b.type) {
    case "settings": {
      ensure(host, "პარამეტრებს მასპინძელი ცვლის");
      ensure(g.phase === "lobby", "თამაში უკვე დაწყებულია");
      g.settings = settings(b.settings, g.players);
      return;
    }
    case "start": {
      ensure(host, "თამაშს მასპინძელი იწყებს");
      ensure(g.phase === "lobby", "თამაში უკვე დაწყებულია");
      ensure(
        g.players.filter((p) => online.has(p.id)).length >= minimumPlayers,
        `საჭიროა მინიმუმ ${minimumPlayers} ონლაინ მოთამაშე`,
      );
      g.rounds = [];
      g.rounds.push(newRound(nextChooser(g)!));
      g.phase = "choosing";
      return;
    }
    case "pass-choice": {
      ensure(g.phase === "choosing" && r, "სიტყვა უკვე არჩეულია");
      ensure(
        host || id === r.chooser,
        "სიტყვის არჩევას მასპინძელი ან ამჟამინდელი მომფიქრებელი გადასცემს",
      );
      const i = g.players.findIndex((p) => p.id === r.chooser);
      r.chooser = g.players[(i + 1) % g.players.length].id;
      return;
    }
    case "word": {
      ensure(g.phase === "choosing" && r, "სიტყვა ახლა არ ირჩევა");
      ensure(id === r.chooser, "სიტყვას ახლა სხვა ირჩევს");
      ensure(typeof b.word === "string", "ჩაწერე სიტყვა");
      const word = normalizeWord(b.word);
      ensure(
        validWord(word),
        "მხოლოდ ერთი სიტყვა ქართული ასოებით, ჰარის გარეშე",
      );
      ensure(
        validChoice(word, g.settings),
        `ამ სირთულეზე სიტყვას უნდა ჰქონდეს ${lengthLabel(g.settings)}`,
      );
      r.word = word;
      r.mask = maskOf(word, []);
      r.startedAt = now;
      r.order = roundOrder(g, r.chooser);
      g.phase = "playing";
      giveTurn(g, r, undefined, now);
      return;
    }
    case "letter": {
      ensure(g.phase === "playing" && r?.word, "რაუნდი არ მიმდინარეობს");
      ensure(!r.out[id] && id !== r.chooser, "შენ ამ რაუნდში აღარ თამაშობ");
      ensure(r.turn === id, "ახლა შენი ჯერი არ არის");
      ensure(
        typeof b.letter === "string" && alphabet.includes(b.letter),
        "აირჩიე ასო",
      );
      const letter = b.letter;
      ensure(!r.letters.includes(letter), "ეს ასო უკვე ითქვა");
      r.letters.push(letter);
      const hit = r.word.includes(letter);
      r.moves.push({ player: id, at: now, letter, hit });
      if (hit) {
        r.mask = maskOf(r.word, r.letters);
        if (!r.mask.includes(null)) return endRound(g, r, id, "letters", now);
        // A right letter keeps the turn: guess again.
        return setTurn(g, r, id, now);
      }
      r.misses[id] = (r.misses[id] || 0) + 1;
      // The shared drawing is finished: everyone loses, the chooser scores.
      if (totalMisses(r) >= maxMisses)
        return endRound(g, r, r.chooser, "hanged", now);
      giveTurn(g, r, id, now);
      return;
    }
    case "solve": {
      ensure(g.phase === "playing" && r?.word, "რაუნდი არ მიმდინარეობს");
      ensure(id !== r.chooser, "საკუთარ სიტყვას ვერ გამოიცნობ");
      ensure(!r.out[id], "შენ ამ რაუნდში აღარ თამაშობ");
      ensure(typeof b.word === "string", "ჩაწერე მთლიანი სიტყვა");
      const word = normalizeWord(b.word);
      ensure(validWord(word), "ჩაწერე ერთი სიტყვა ქართული ასოებით");
      const hit = word === r.word;
      r.moves.push({ player: id, at: now, word, hit });
      if (hit) return endRound(g, r, id, "word", now);
      r.out[id] = "wrong-word";
      settle(g, r, id, now);
      return;
    }
    case "next": {
      ensure(g.phase === "review", "რაუნდი ჯერ არ დასრულებულა");
      const chooser = nextChooser(g)!;
      ensure(
        host || id === chooser,
        "შემდეგ რაუნდს მასპინძელი ან შემდეგი მომფიქრებელი იწყებს",
      );
      g.rounds.push(newRound(chooser));
      g.phase = "choosing";
      return;
    }
    case "finish": {
      ensure(host, "თამაშს მასპინძელი ასრულებს");
      ensure(g.phase !== "lobby" && g.phase !== "finished", "თამაში არ მიმდინარეობს");
      if (r && !r.endedAt) {
        if (r.startedAt) endRound(g, r, undefined, "skip", now);
        else g.rounds.pop();
      }
      g.phase = "finished";
      return;
    }
    case "rematch": {
      ensure(host, "ახალ თამაშს მასპინძელი იწყებს");
      ensure(g.phase === "finished", "ჯერ დაასრულეთ თამაში");
      g.rounds = [];
      g.phase = "lobby";
      return;
    }
  }
  throw new Error("უცნობი მოქმედება");
}
/**
 * When the current turn should be skipped: the timer ran out, the player has
 * been offline for 15 seconds, or they left the room (`members` lacks them).
 * A socket that is merely reconnecting has no `offlineAt` and is not skipped.
 */
export function turnDue(g: Game, online: Set<string>, members?: Set<string>) {
  const r = g.rounds.at(-1);
  if (g.phase !== "playing" || !r?.turn) return undefined;
  const times: number[] = [];
  if (r.deadline) times.push(r.deadline);
  if (members && !members.has(r.turn)) times.push(r.turnAt || 0);
  else if (!online.has(r.turn)) {
    const p = g.players.find((p) => p.id === r.turn);
    if (p?.offlineAt)
      times.push(Math.max(r.turnAt || 0, p.offlineAt) + offlineSkipMs);
  }
  return times.length ? Math.min(...times) : undefined;
}
/** Skip the current turn when it is due. Returns whether anything changed. */
export function tick(
  g: Game,
  online: Set<string>,
  now = Date.now(),
  members?: Set<string>,
) {
  const due = turnDue(g, online, members),
    r = g.rounds.at(-1);
  if (due === undefined || now < due || !r?.turn) return false;
  r.moves.push({ player: r.turn, at: now, hit: false, skipped: true });
  giveTurn(g, r, r.turn, now);
  return true;
}
/** What one player may see: the secret word only for its author. */
export function view(g: Game, id: string, online: Set<string>) {
  const out = structuredClone(g);
  out.players = out.players.map((p) => ({ ...p, online: online.has(p.id) }));
  for (const r of out.rounds)
    if (!r.endedAt && r.chooser !== id) delete r.word;
  return out;
}

import { makeRound, normalizeWord, type Game, type Guess } from "../src/game";
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function name(value: unknown) {
  ensure(
    typeof value === "string" && !!value.trim() && value.trim().length <= 40,
    "ჩაწერე სახელი — მაქსიმუმ 40 სიმბოლო",
  );
  return value.trim();
}
export function createGame(
  code: string,
  id: string,
  playerName: unknown,
): Game {
  return {
    code,
    host: id,
    players: [{ id, name: name(playerName), ready: true }],
    phase: "lobby",
    rounds: [],
    expiresAt: Date.now() + 86400000,
    version: 0,
  };
}
export function view(g: Game, id: string, online: Set<string>): Game {
  const result = structuredClone(g);
  result.players = result.players.map((p) => ({
    ...p,
    online: online.has(p.id),
  }));
  for (const r of result.rounds) {
    r.progress = Object.fromEntries(
      g.players.map((p) => {
        const guesses = r.guesses.filter(
          (x) => x.player === p.id && x.status === "scored",
        );
        return [
          p.id,
          {
            best: Math.max(0, ...guesses.map((x) => x.score || 0)),
            attempts: guesses.length,
          },
        ];
      }),
    );
    delete r.checkId;
    if (!r.endedAt) {
      if (r.setter !== id) delete r.word;
      r.guesses = r.guesses.filter((x) => x.player === id);
    }
  }
  return result;
}
export function closeRound(
  g: Game,
  reason: "guessed" | "skip" | "finish",
  winner?: string,
) {
  const r = g.rounds.at(-1);
  if (!r || !["choosing", "playing"].includes(g.phase)) return false;
  r.endedAt = Date.now();
  r.reason = reason;
  if (winner) r.winner = winner;
  delete r.checking;
  delete r.checkId;
  for (const guess of r.guesses)
    if (guess.status === "pending") {
      guess.status = "failed";
      guess.message = "რაუნდი დასრულდა";
    }
  g.phase = "review";
  return true;
}
export function nextSetter(g: Game, online: Set<string>) {
  const r = g.rounds.at(-1);
  if (r?.winner) return r.winner;
  const i = g.players.findIndex((p) => p.id === r?.setter);
  for (let n = 1; n <= g.players.length; n++) {
    const p = g.players[(i + n) % g.players.length];
    if (online.has(p.id)) return p.id;
  }
  return g.host;
}
export function command(
  g: Game,
  id: string,
  b: Record<string, any>,
  online: Set<string>,
) {
  const host = g.host === id,
    player = g.players.find((p) => p.id === id);
  ensure(player, "მოთამაშე ვერ მოიძებნა");
  const r = g.rounds.at(-1);
  if (["start", "remove", "finish", "rematch"].includes(b.type))
    ensure(host, "ეს მოქმედება მხოლოდ მასპინძელს შეუძლია");
  if (["ready", "start", "remove"].includes(b.type))
    ensure(g.phase === "lobby", "თამაში უკვე დაწყებულია");
  if (["next", "skip", "finish", "set-word", "guess"].includes(b.type))
    ensure(r && b.round === r.id, "რაუნდი შეიცვალა — სცადე ხელახლა");
  switch (b.type) {
    case "ready":
      ensure(typeof b.ready === "boolean", "არასწორი სტატუსი");
      player.ready = b.ready;
      break;
    case "remove":
      ensure(
        b.player !== id && g.players.some((p) => p.id === b.player),
        "აირჩიე სხვა მოთამაშე",
      );
      g.players = g.players.filter((p) => p.id !== b.player);
      break;
    case "start":
      ensure(g.players.length >= 3, "საჭიროა მინიმუმ 3 მოთამაშე");
      ensure(
        g.players.every((p) => p.ready && online.has(p.id)),
        "დაელოდე ყველას შეერთებასა და მზადყოფნას",
      );
      g.rounds.push(makeRound(id));
      g.phase = "choosing";
      break;
    case "set-word":
      ensure(
        g.phase === "choosing" && r?.setter === id && !r.checking,
        "სიტყვას ახლა მხოლოდ მომფიქრებელი ირჩევს",
      );
      r.word = normalizeWord(b.word);
      r.checking = true;
      r.checkId = crypto.randomUUID();
      break;
    case "guess": {
      ensure(
        g.phase === "playing" && r && r.setter !== id,
        "პასუხს მხოლოდ გამომცნობი აგზავნის",
      );
      const text = normalizeWord(b.word);
      ensure(
        typeof b.id === "string" && /^[a-f0-9-]{36}$/i.test(b.id),
        "მოთხოვნა არასწორია",
      );
      if (r.guesses.some((x) => x.id === b.id)) return;
      ensure(
        !r.guesses.some((x) => x.player === id && x.status === "pending"),
        "დაელოდე წინა სიტყვის შეფასებას",
      );
      ensure(
        !r.guesses.some(
          (x) =>
            x.player === id &&
            x.text === text &&
            ["scored", "invalid"].includes(x.status),
        ),
        "ეს სიტყვა უკვე სცადე",
      );
      ensure(
        r.guesses.length < 2000,
        "რაუნდში მცდელობების ლიმიტი ამოიწურა — მასპინძელმა გამოტოვოს რაუნდი",
      );
      const last = r.guesses.filter((x) => x.player === id).at(-1);
      ensure(
        !last || Date.now() - last.at >= 700,
        "ცოტა მოიცადე და შემდეგ სცადე",
      );
      const guess: Guess = {
        id: b.id,
        player: id,
        text,
        status: "pending",
        at: Date.now(),
      };
      r.guesses.push(guess);
      if (text === r.word) {
        guess.status = "scored";
        guess.score = 100;
        closeRound(g, "guessed", id);
      }
      break;
    }
    case "skip":
      ensure(
        ["choosing", "playing"].includes(g.phase) && (host || r?.setter === id),
        "რაუნდს მასპინძელი ან სიტყვის მომფიქრებელი გამოტოვებს",
      );
      closeRound(g, "skip");
      break;
    case "next":
      ensure(
        g.phase === "review" && (host || r?.winner === id),
        "შემდეგ რაუნდს გამარჯვებული ან მასპინძელი ხსნის",
      );
      g.rounds.push(makeRound(nextSetter(g, online)));
      g.phase = "choosing";
      break;
    case "finish":
      ensure(
        ["choosing", "playing", "review"].includes(g.phase),
        "თამაში უკვე დასრულებულია",
      );
      closeRound(g, "finish");
      g.phase = "finished";
      break;
    case "rematch":
      ensure(g.phase === "finished", "ჯერ დაასრულე თამაში");
      g.phase = "lobby";
      g.rounds = [];
      for (const p of g.players) p.ready = p.id === id;
      break;
    default:
      throw Error("უცნობი მოქმედება");
  }
}

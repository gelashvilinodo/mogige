import {
  defaultSettings,
  eligibleWinners,
  minimum,
  nextDrawer,
  type Game,
  type Settings,
  type Board,
  newBoard,
  canSeeWord,
  type PublicGame,
  type Point,
  normalizeGuess,
  editDistance,
  canGuess,
} from "../../../src/games/draw/game";
import { words, categoryNames } from "../../../src/words";
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function playerName(value: unknown) {
  ensure(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.trim().length <= 40,
    "ჩაწერე სახელი — მაქსიმუმ 40 სიმბოლო",
  );
  return value.trim();
}
export function settings(input: unknown): Settings {
  ensure(!!input && typeof input === "object", "აირჩიე თამაშის პარამეტრები");
  const s = input as Settings;
  ensure(["individual", "teams"].includes(s.mode), "აირჩიე რეჟიმი");
  ensure(
    ["rotation", "winner"].includes(s.turnOrder),
    "აირჩიე მხატვრების რიგი",
  );
  ensure(
    Number.isInteger(s.seconds) && s.seconds >= 10 && s.seconds <= 600,
    "დრო უნდა იყოს 10–600 წამი",
  );
  ensure(
    ["all", "easy", "medium", "hard"].includes(s.difficulty),
    "აირჩიე სირთულე",
  );
  ensure(
    s.category === "all" || Object.keys(categoryNames).includes(s.category),
    "აირჩიე კატეგორია",
  );
  ensure(
    s.first === undefined || typeof s.first === "string",
    "აირჩიე პირველი მხატვარი",
  );
  return {
    mode: s.mode,
    turnOrder: s.turnOrder,
    seconds: s.seconds,
    difficulty: s.difficulty,
    category: s.category,
    ...(s.first ? { first: s.first } : {}),
  };
}
export function createGame(
  code: string,
  id: string,
  name: unknown,
  options: unknown,
  now = Date.now(),
): Game {
  return {
    code,
    host: id,
    settings: settings(options || defaultSettings),
    players: [{ id, name: playerName(name), ready: true }],
    teams: [
      { id: crypto.randomUUID(), name: "გუნდი 1" },
      { id: crypto.randomUUID(), name: "გუნდი 2" },
    ],
    phase: "lobby",
    rounds: [],
    used: [],
    teamTurns: {},
    expiresAt: now + 86400000,
    version: 0,
  };
}
export function validateStart(g: Game, online: Set<string>) {
  ensure(
    g.players.length >= minimum(g),
    `საჭიროა მინიმუმ ${minimum(g)} მოთამაშე`,
  );
  ensure(
    g.players.every((p) => p.ready && online.has(p.id)),
    "დაელოდე ყველას შეერთებას და მზადყოფნას",
  );
  if (g.settings.mode === "teams") {
    ensure(
      g.teams.length >= 2 &&
        g.players.every((p) => g.teams.some((t) => t.id === p.team)),
      "ყველა მოთამაშე გუნდში გადაანაწილე",
    );
    ensure(
      g.teams.every(
        (t) => g.players.filter((p) => p.team === t.id).length >= 2,
      ),
      "თითოეულ გუნდში საჭიროა მინიმუმ 2 მოთამაშე",
    );
  }
  ensure(
    !g.settings.first || g.players.some((p) => p.id === g.settings.first),
    "აირჩიე პირველი მხატვარი",
  );
}
export function chooseWord(g: Game) {
  let pool = words.filter(
    (w) =>
      (g.settings.category === "all" || w.category === g.settings.category) &&
      (g.settings.difficulty === "all" ||
        w.difficulty === g.settings.difficulty),
  );
  ensure(pool.length, "ამ კატეგორიაში სიტყვა ვერ მოიძებნა");
  const unused = pool.filter((w) => !g.used.includes(w.id));
  if (unused.length) pool = unused;
  else {
    const last = g.rounds.at(-1)?.wordId;
    g.used = [];
    if (pool.length > 1) pool = pool.filter((w) => w.id !== last);
  }
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  const word = pool[random % pool.length];
  g.used.push(word.id);
  return word;
}
export function prepare(g: Game) {
  const drawer = nextDrawer(g);
  ensure(drawer, "მხატვარი ვერ მოიძებნა");
  const word = chooseWord(g);
  g.rounds.push({
    id: crypto.randomUUID(),
    drawer: drawer.id,
    ...(g.settings.mode === "teams" ? { team: drawer.team } : {}),
    word: word.text,
    wordId: word.id,
  });
  if (g.settings.mode === "teams" && drawer.team)
    g.teamTurns[drawer.team] = (g.teamTurns[drawer.team] || 0) + 1;
  g.phase = "ready";
}
export function endRound(
  g: Game,
  reason: "guessed" | "timer" | "skip" | "finish",
  winner?: string,
  now = Date.now(),
) {
  const r = g.rounds.at(-1);
  if (!r || !["ready", "playing"].includes(g.phase)) return false;
  r.reason = reason;
  r.endedAt = now;
  if (winner) r.winner = winner;
  g.phase = "review";
  return true;
}
export function expire(g: Game, now = Date.now()) {
  const deadline = g.rounds.at(-1)?.deadline;
  if (g.phase === "playing" && deadline !== undefined && now >= deadline)
    return endRound(g, "timer", undefined, now);
  return false;
}
export function publicView(
  g: Game,
  id: string,
  online: Set<string>,
): PublicGame {
  const { used: _, ...view } = structuredClone(g);
  view.players = view.players.map((p) => ({ ...p, online: online.has(p.id) }));
  const seesWord = canSeeWord(g, id);
  for (const r of view.rounds) {
    delete r.wordId;
    if (!r.endedAt && !seesWord) delete r.word;
    // Near misses would leak the word to other guessers mid-round.
    if (!r.endedAt && !seesWord && r.guesses)
      r.guesses = r.guesses.filter((x) => !x.close || x.player === id);
  }
  // Older rounds' guess feeds are never shown; keep sync payloads small.
  for (const r of view.rounds.slice(0, -1)) delete r.guesses;
  return view;
}
export function command(
  g: Game,
  id: string,
  b: Record<string, any>,
  online: Set<string>,
  now = Date.now(),
) {
  const host = g.host === id;
  const player = g.players.find((p) => p.id === id);
  ensure(player, "მოთამაშე ვერ მოიძებნა");
  if (
    [
      "settings",
      "teams",
      "assign",
      "balance",
      "remove",
      "start",
      "finish",
      "rematch",
    ].includes(b.type)
  )
    ensure(host, "ეს მოქმედება მხოლოდ მასპინძელს შეუძლია");
  if (
    [
      "settings",
      "teams",
      "assign",
      "balance",
      "remove",
      "ready",
      "start",
    ].includes(b.type)
  )
    ensure(g.phase === "lobby", "თამაში უკვე დაწყებულია");
  const r = g.rounds.at(-1);
  if (
    ["begin", "winner", "skip", "change-word", "next", "finish"].includes(
      b.type,
    )
  )
    ensure(r && b.round === r.id, "რაუნდი შეიცვალა — სცადე ხელახლა");
  if (["begin", "winner", "skip", "change-word"].includes(b.type))
    ensure(
      (b.wordChanges ?? 0) === (r?.wordChanges || 0),
      "სიტყვა შეიცვალა — სცადე ხელახლა",
    );
  switch (b.type) {
    case "change-word": {
      ensure(
        (g.phase === "ready" || g.phase === "playing") && r?.drawer === id,
        "ახალ სიტყვას მხოლოდ მხატვარი ითხოვს",
      );
      const word = chooseWord(g);
      r.word = word.text;
      r.wordId = word.id;
      r.wordChanges = (r.wordChanges || 0) + 1;
      break;
    }
    case "settings": {
      g.settings = settings(b.settings);
      for (const p of g.players) p.ready = p.id === g.host;
      break;
    }
    case "ready":
      ensure(typeof b.ready === "boolean", "არასწორი სტატუსი");
      player.ready = b.ready;
      break;
    case "teams": {
      ensure(
        Array.isArray(b.teams) && b.teams.length >= 2 && b.teams.length <= 10,
        "შესაძლებელია 2–10 გუნდის შექმნა",
      );
      const ids = new Set<string>();
      g.teams = b.teams.map((t: any) => {
        ensure(
          typeof t.id === "string" &&
            /^[0-9a-f-]{36}$/i.test(t.id) &&
            !ids.has(t.id),
          "არასწორი გუნდი",
        );
        ids.add(t.id);
        return { id: t.id, name: playerName(t.name) };
      });
      for (const p of g.players) if (!ids.has(p.team || "")) delete p.team;
      break;
    }
    case "assign": {
      const target = g.players.find((p) => p.id === b.player);
      ensure(
        target && (b.team === "" || g.teams.some((t) => t.id === b.team)),
        "აირჩიე მოთამაშე და გუნდი",
      );
      if (b.team) target.team = b.team;
      else delete target.team;
      break;
    }
    case "balance": {
      const shuffled = [...g.players];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      shuffled.forEach((p, i) => {
        p.team = g.teams[i % g.teams.length].id;
      });
      break;
    }
    case "remove": {
      ensure(
        b.player !== id && g.players.some((p) => p.id === b.player),
        "საკუთარ თავს ვერ წაშლი",
      );
      g.players = g.players.filter((p) => p.id !== b.player);
      if (g.settings.first === b.player) delete g.settings.first;
      break;
    }
    case "start":
      validateStart(g, online);
      prepare(g);
      break;
    case "begin":
      ensure(
        g.phase === "ready" && r?.drawer === id,
        "რაუნდს მხოლოდ მხატვარი იწყებს",
      );
      g.phase = "playing";
      r.startedAt = now;
      if (g.settings.mode === "teams")
        r.deadline = now + g.settings.seconds * 1000;
      break;
    case "winner": {
      ensure(
        g.phase === "playing" && r?.drawer === id,
        "გამარჯვებულს მხოლოდ მხატვარი ირჩევს",
      );
      ensure(
        eligibleWinners(g).some((p) => p.id === b.player),
        "აირჩიე გამომცნობი მოთამაშე",
      );
      endRound(g, "guessed", b.player, now);
      break;
    }
    case "guess": {
      ensure(
        r && b.round === r.id && canGuess(g, id),
        g.phase === "playing"
          ? "ამ რაუნდში შენ ვერ გამოიცნობ"
          : "რაუნდი ჯერ არ დაწყებულა",
      );
      ensure(
        typeof b.text === "string" && b.text.trim().length > 0,
        "ჩაწერე პასუხი",
      );
      const text = b.text.trim().slice(0, 40);
      const guesses = (r.guesses ||= []);
      ensure(guesses.length < 400, "ამ რაუნდში ძალიან ბევრი ვარაუდია");
      const last = guesses.filter((x) => x.player === id).at(-1);
      ensure(!last || now - last.at >= 600, "ცოტა მოიცადე");
      const guess = normalizeGuess(text),
        answer = normalizeGuess(r.word || "");
      const correct = !!answer && guess === answer;
      const close =
        !correct && answer.length >= 4 && editDistance(guess, answer) <= 1;
      guesses.push({
        id: crypto.randomUUID(),
        player: id,
        text,
        at: now,
        ...(correct ? { correct } : {}),
        ...(close ? { close } : {}),
      });
      if (correct) endRound(g, "guessed", id, now);
      break;
    }
    case "skip": {
      ensure(
        g.phase === "ready" || g.phase === "playing",
        "რაუნდი დასრულებულია",
      );
      const drawer = g.players.find((p) => p.id === r?.drawer);
      ensure(
        r?.drawer === id ||
          (host &&
            drawer?.offlineAt !== undefined &&
            !online.has(drawer.id) &&
            now >= drawer.offlineAt + 15000),
        "გამოტოვება მხატვარს შეუძლია; გათიშულ მხატვარს მასპინძელი 15 წამში ჩაანაცვლებს",
      );
      endRound(g, "skip", undefined, now);
      break;
    }
    case "next":
      ensure(
        g.phase === "review" && (host || r?.drawer === id),
        "შემდეგ რაუნდს მასპინძელი ან მხატვარი ამზადებს",
      );
      prepare(g);
      break;
    case "finish":
      ensure(
        ["ready", "playing", "review"].includes(g.phase),
        "თამაში უკვე დასრულებულია",
      );
      endRound(g, "finish", undefined, now);
      g.phase = "finished";
      break;
    case "rematch":
      ensure(g.phase === "finished", "ჯერ დაასრულე თამაში");
      g.phase = "lobby";
      g.rounds = [];
      g.used = [];
      g.teamTurns = {};
      for (const p of g.players) p.ready = p.id === id;
      break;
    default:
      throw new Error("უცნობი მოქმედება");
  }
}
export function ink(g: Game, board: Board, id: string, b: Record<string, any>) {
  const r = g.rounds.at(-1);
  ensure(
    g.phase === "playing" && r?.drawer === id,
    "ამჟამად მხოლოდ მხატვარს შეუძლია ხატვა",
  );
  ensure(
    b.round === r.id && board.round === r.id && b.revision === board.revision,
    "დაფა განახლდა",
  );
  if (b.type === "clear") {
    board.strokes = [];
    board.points = 0;
    board.revision++;
    return true;
  }
  if (b.type === "undo") {
    const last = board.strokes.pop();
    if (last) board.points -= last.points.length;
    board.revision++;
    return true;
  }
  ensure(
    typeof b.stroke === "string" &&
      /^[a-zA-Z0-9-]{1,60}$/.test(b.stroke) &&
      Number.isInteger(b.seq) &&
      b.seq >= 0,
    "არასწორი ხაზი",
  );
  ensure(
    Array.isArray(b.points) &&
      b.points.length <= 64 &&
      typeof b.end === "boolean",
    "არასწორი წერტილები",
  );
  const points = b.points as Point[];
  ensure(
    points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(
          (v) =>
            typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1,
        ),
    ),
    "არასწორი კოორდინატები",
  );
  let stroke = board.strokes.find((s) => s.id === b.stroke);
  if (stroke && b.seq <= stroke.seq) return false;
  ensure(!stroke?.ended, "ხაზი უკვე დასრულებულია");
  ensure(
    (stroke ? stroke.seq + 1 : 0) === b.seq,
    "ხაზის ნაწილი გამოტოვებულია — აღადგინე კავშირი",
  );
  ensure(
    board.points + points.length <= 60000 &&
      (stroke || board.strokes.length < 1200),
    "დაფა შეივსო — გამოიყენე გაუქმება ან გასუფთავება",
  );
  if (!stroke) {
    stroke = { id: b.stroke, points: [], seq: -1 };
    board.strokes.push(stroke);
  }
  stroke.points.push(...points);
  stroke.seq = b.seq;
  stroke.ended = b.end;
  board.points += points.length;
  return true;
}
export { newBoard };

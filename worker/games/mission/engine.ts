import {
  activeTask,
  catchMs,
  defaultSettings,
  difficulties,
  minimumPlayers,
  minuteOptions,
  modes,
  protestWindowMs,
  voteMs,
  type Claim,
  type Game,
  type Round,
  type Settings,
} from "../../../src/games/mission/game";
import { drawMission } from "../../../src/games/mission/missions";
export function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function settings(input: unknown): Settings {
  ensure(!!input && typeof input === "object", "აირჩიე პარამეტრები");
  const s = input as Settings;
  ensure(
    (minuteOptions as readonly number[]).includes(s.minutes),
    "აირჩიე რაუნდის ხანგრძლივობა",
  );
  ensure(s.difficulty in difficulties, "აირჩიე სირთულე");
  ensure(s.mode in modes, "აირჩიე რეჟიმი");
  return { minutes: s.minutes, difficulty: s.difficulty, mode: s.mode };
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
type Random = () => number;
/** Give `player` a new mission, avoiding any text used in this game. */
function assign(g: Game, r: Round, player: string, now: number, random: Random) {
  const used = new Set(
    g.rounds.flatMap((x) => x.tasks.map((t) => t.text!)).filter(Boolean),
  );
  const { kind, text } = drawMission(g.settings.difficulty, used, random);
  r.tasks.push({
    id: crypto.randomUUID(),
    player,
    kind,
    text,
    at: now,
    status: "active",
  });
}
function newRound(g: Game, now: number, random: Random) {
  const r: Round = {
    id: crypto.randomUUID(),
    startedAt: now,
    deadline: now + g.settings.minutes * 60000,
    tasks: [],
    claims: [],
    catches: [],
  };
  g.rounds.push(r);
  for (const p of g.players) assign(g, r, p.id, now, random);
  g.phase = "playing";
}
/** Majority "didn't" overturns; a tie or no votes keeps the claim. */
function resolveProtest(g: Game, r: Round, c: Claim) {
  const p = c.protest;
  if (!p || p.result) return;
  const votes = Object.values(p.votes),
    no = votes.filter((v) => !v).length;
  p.result = no > votes.length - no ? "overturned" : "kept";
  // One mission a round: an overturned mission is back in play.
  if (p.result === "overturned" && g.settings.mode === "single" && !r.endedAt) {
    const t = r.tasks.find((t) => t.id === c.task);
    if (t && !activeTask(r, t.player)) {
      t.status = "active";
      delete t.endedAt;
    }
  }
}
function endRound(g: Game, r: Round, now: number) {
  for (const c of r.claims) resolveProtest(g, r, c);
  r.endedAt = now;
  for (const t of r.tasks)
    if (t.status === "active") {
      t.status = "expired";
      t.endedAt = now;
    }
  for (const c of r.catches) if (!c.result) c.result = "dropped";
  g.phase = "review";
}
/** One mission a round: the round is over once nobody has one left. */
function settle(g: Game, r: Round, now: number) {
  if (
    g.settings.mode === "single" &&
    !r.tasks.some((t) => t.status === "active") &&
    !r.claims.some((c) => c.protest && !c.protest.result)
  )
    endRound(g, r, now);
}
const isPlayer = (g: Game, id: unknown) =>
  typeof id === "string" && g.players.some((p) => p.id === id);
type Command = { type: string; [key: string]: unknown };
export function command(
  g: Game,
  id: string,
  b: Command,
  online: Set<string>,
  now = Date.now(),
  random: Random = Math.random,
) {
  const host = g.host === id,
    r = g.rounds.at(-1);
  ensure(isPlayer(g, id), "ხელახლა შემოდი ოთახში");
  // Stale clicks from an older round must never act on the new one.
  if (["claim", "protest", "vote", "swap", "catch", "answer"].includes(b.type)) {
    ensure(r && b.round === r.id, "რაუნდი უკვე შეიცვალა");
    ensure(g.phase === "playing" && !r.endedAt, "რაუნდი დასრულებულია");
  }
  switch (b.type) {
    case "settings": {
      ensure(host, "პარამეტრებს მასპინძელი ცვლის");
      ensure(g.phase === "lobby", "თამაში უკვე დაწყებულია");
      g.settings = settings(b.settings);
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
      newRound(g, now, random);
      return;
    }
    case "claim": {
      const t = activeTask(r!, id);
      ensure(t && t.id === b.task, "ეს მისია აღარ არის აქტიური");
      ensure(isPlayer(g, b.victim) && b.victim !== id, "აირჩიე, ვინ შეასრულა");
      t.status = "done";
      t.endedAt = now;
      r!.claims.push({
        id: crypto.randomUUID(),
        task: t.id,
        agent: id,
        victim: b.victim as string,
        kind: t.kind!,
        text: t.text!,
        at: now,
      });
      // Someone trying to catch this mission is too late now.
      for (const c of r!.catches)
        if (c.task === t.id && !c.result) c.result = "dropped";
      if (g.settings.mode === "endless") assign(g, r!, id, now, random);
      settle(g, r!, now);
      return;
    }
    case "protest": {
      const c = r!.claims.find((c) => c.id === b.claim);
      ensure(c, "ეს შესრულება ვერ მოიძებნა");
      ensure(c.victim === id, "გაპროტესტება მხოლოდ შენზე მონიშნულს შეგიძლია");
      ensure(!c.protest, "უკვე გააპროტესტე");
      ensure(now - c.at <= protestWindowMs, "გაპროტესტების დრო გავიდა");
      const voters = g.players
        .filter((p) => p.id !== c.agent && p.id !== c.victim && online.has(p.id))
        .map((p) => p.id);
      c.protest = { at: now, deadline: now + voteMs, votes: {}, voters };
      if (!voters.length) resolveProtest(g, r!, c);
      return;
    }
    case "vote": {
      const c = r!.claims.find((c) => c.id === b.claim);
      ensure(c?.protest && !c.protest.result, "კენჭისყრა დასრულებულია");
      ensure(c.protest.voters.includes(id), "ამ კენჭისყრაში არ მონაწილეობ");
      ensure(typeof b.said === "boolean", "აირჩიე პასუხი");
      c.protest.votes[id] = b.said;
      if (c.protest.voters.every((v) => v in c.protest!.votes))
        resolveProtest(g, r!, c);
      settle(g, r!, now);
      return;
    }
    case "swap": {
      const t = activeTask(r!, id);
      ensure(t && t.id === b.task, "ეს მისია აღარ არის აქტიური");
      t.status = "swapped";
      t.endedAt = now;
      for (const c of r!.catches)
        if (c.task === t.id && !c.result) c.result = "dropped";
      assign(g, r!, id, now, random);
      return;
    }
    case "catch": {
      ensure(isPlayer(g, b.target) && b.target !== id, "აირჩიე მოთამაშე");
      const t = activeTask(r!, b.target as string);
      ensure(t, "მას ახლა მისია არ აქვს");
      ensure(
        !r!.catches.some((c) => !c.result && (c.catcher === id || c.target === b.target)),
        "ჯერ წინა დაჭერა უნდა დასრულდეს",
      );
      r!.catches.push({
        id: crypto.randomUUID(),
        catcher: id,
        target: b.target as string,
        task: t.id,
        at: now,
      });
      return;
    }
    case "answer": {
      const c = r!.catches.find((c) => c.id === b.catch);
      ensure(c && !c.result, "ეს დაჭერა უკვე დასრულდა");
      ensure(c.target === id, "პასუხს მისიის მფლობელი იძლევა");
      ensure(typeof b.right === "boolean", "აირჩიე პასუხი");
      const t = r!.tasks.find((t) => t.id === c.task);
      if (t?.status !== "active") {
        c.result = "dropped";
        return;
      }
      c.result = b.right ? "right" : "wrong";
      if (b.right) {
        t.status = "caught";
        t.endedAt = now;
        c.text = t.text;
        if (g.settings.mode === "endless") assign(g, r!, id, now, random);
        settle(g, r!, now);
      }
      return;
    }
    case "end-round": {
      ensure(host, "რაუნდს მასპინძელი ასრულებს");
      ensure(g.phase === "playing" && r && !r.endedAt, "რაუნდი არ მიმდინარეობს");
      endRound(g, r, now);
      return;
    }
    case "next": {
      ensure(host, "შემდეგ რაუნდს მასპინძელი იწყებს");
      ensure(g.phase === "review", "რაუნდი ჯერ არ დასრულებულა");
      newRound(g, now, random);
      return;
    }
    case "finish": {
      ensure(host, "თამაშს მასპინძელი ასრულებს");
      ensure(g.phase === "playing" || g.phase === "review", "თამაში არ მიმდინარეობს");
      if (r && !r.endedAt) endRound(g, r, now);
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
/** The next moment something times out: the round, a vote or a catch. */
export function due(g: Game) {
  const r = g.rounds.at(-1);
  if (g.phase !== "playing" || !r || r.endedAt) return undefined;
  const times = [r.deadline];
  for (const c of r.claims)
    if (c.protest && !c.protest.result) times.push(c.protest.deadline);
  for (const c of r.catches) if (!c.result) times.push(c.at + catchMs);
  return Math.min(...times);
}
/** Apply whatever has timed out. Returns whether anything changed. */
export function tick(g: Game, now = Date.now()) {
  const at = due(g),
    r = g.rounds.at(-1);
  if (at === undefined || now < at || !r) return false;
  if (now >= r.deadline) {
    endRound(g, r, now);
    return true;
  }
  for (const c of r.claims)
    if (c.protest && !c.protest.result && now >= c.protest.deadline)
      resolveProtest(g, r, c);
  for (const c of r.catches)
    if (!c.result && now >= c.at + catchMs) c.result = "dropped";
  settle(g, r, now);
  return true;
}
/** What one player may see: other players' live missions stay secret. */
export function view(g: Game, id: string, online: Set<string>) {
  const out = structuredClone(g);
  out.players = out.players.map((p) => ({ ...p, online: online.has(p.id) }));
  for (const r of out.rounds)
    if (!r.endedAt)
      for (const t of r.tasks)
        if (t.player !== id && (t.status === "active" || t.status === "swapped")) {
          delete t.text;
          delete t.kind;
        }
  return out;
}

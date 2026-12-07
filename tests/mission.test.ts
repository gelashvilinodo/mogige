import { test } from "node:test";
import assert from "node:assert/strict";
import { command, createGame, due, tick, view } from "../worker/games/mission/engine";
import {
  activeTask,
  catchMs,
  protestWindowMs,
  score,
  voteMs,
  type Game,
  type Settings,
} from "../src/games/mission/game";
import { drawMission, missionBank } from "../src/games/mission/missions";
function fixture(count = 4, s: Partial<Settings> = {}) {
  const g = createGame("1234", "p0", "ანა");
  for (let i = 1; i < count; i++) g.players.push({ id: `p${i}`, name: `მ${i}` });
  g.settings = { ...g.settings, ...s };
  return g;
}
const all = (g: Game) => new Set(g.players.map((p) => p.id));
function act(g: Game, id: string, type: string, body: Record<string, unknown> = {}, now = 1000) {
  command(g, id, { type, round: g.rounds.at(-1)?.id, ...body }, all(g), now);
}
const task = (g: Game, id: string) => activeTask(g.rounds.at(-1)!, id)!;
function started(count = 4, s: Partial<Settings> = {}) {
  const g = fixture(count, s);
  act(g, "p0", "start");
  return g;
}
test("start: host only, minimum players, everyone gets a secret mission", () => {
  const g = fixture(2);
  assert.throws(() => act(g, "p0", "start"), /მინიმუმ 3/);
  g.players.push({ id: "p2", name: "გ" });
  assert.throws(() => act(g, "p1", "start"), /მასპინძელი/);
  act(g, "p0", "start");
  assert.equal(g.phase, "playing");
  const r = g.rounds[0];
  assert.equal(r.tasks.length, 3);
  assert.equal(r.deadline, 1000 + 5 * 60000);
  assert.equal(new Set(r.tasks.map((t) => t.text)).size, 3, "no repeats");
  const mine = view(g, "p1", all(g)).rounds[0].tasks;
  assert.ok(mine.find((t) => t.player === "p1")!.text);
  assert.equal(mine.find((t) => t.player === "p2")!.text, undefined);
  assert.equal(mine.find((t) => t.player === "p2")!.kind, undefined);
});
test("difficulty decides the mix: easy only says, hard can bring", () => {
  for (let i = 0; i < 50; i++)
    assert.equal(drawMission("easy", new Set()).kind, "say");
  assert.equal(drawMission("medium", new Set(), () => 0.99).kind, "do");
  assert.equal(drawMission("hard", new Set(), () => 0.99).kind, "bring");
  assert.equal(drawMission("hard", new Set(), () => 0.1).kind, "say");
  for (const list of Object.values(missionBank)) assert.ok(list.length >= 20);
});
test("claim scores by kind, victim loses one, endless mode deals a new mission", () => {
  const g = started();
  const t = task(g, "p1");
  t.kind = "do";
  act(g, "p1", "claim", { task: t.id, victim: "p2" });
  assert.equal(score(g, "p1"), 2);
  assert.equal(score(g, "p2"), -1);
  assert.notEqual(task(g, "p1").id, t.id, "a new mission straight away");
  assert.throws(() => act(g, "p1", "claim", { task: t.id, victim: "p2" }), /აქტიური/);
  assert.throws(() => act(g, "p1", "claim", { task: task(g, "p1").id, victim: "p1" }), /ვინ/);
});
test("swap costs half a point and deals a new mission", () => {
  const g = started();
  const t = task(g, "p1");
  act(g, "p1", "swap", { task: t.id });
  assert.equal(score(g, "p1"), -0.5);
  assert.notEqual(task(g, "p1").id, t.id);
});
test("protest: majority 'didn't' overturns, a tie keeps the claim", () => {
  const g = started();
  const t = task(g, "p1");
  t.kind = "say";
  act(g, "p1", "claim", { task: t.id, victim: "p2" });
  const c = g.rounds[0].claims[0];
  assert.throws(() => act(g, "p3", "protest", { claim: c.id }), /შენზე/);
  act(g, "p2", "protest", { claim: c.id }, 2000);
  assert.deepEqual(c.protest!.voters, ["p0", "p3"]);
  assert.throws(() => act(g, "p1", "vote", { claim: c.id, said: true }), /არ მონაწილეობ/);
  act(g, "p0", "vote", { claim: c.id, said: false });
  act(g, "p3", "vote", { claim: c.id, said: false });
  assert.equal(c.protest!.result, "overturned");
  assert.equal(score(g, "p1"), 0);
  assert.equal(score(g, "p2"), 0);
  // A tie keeps it, and so does a vote nobody answered.
  const t2 = task(g, "p1");
  t2.kind = "say";
  act(g, "p1", "claim", { task: t2.id, victim: "p3" }, 3000);
  const c2 = g.rounds[0].claims[1];
  act(g, "p3", "protest", { claim: c2.id }, 3000);
  act(g, "p0", "vote", { claim: c2.id, said: true }, 3000);
  act(g, "p2", "vote", { claim: c2.id, said: false }, 3000);
  assert.equal(c2.protest!.result, "kept");
  assert.equal(score(g, "p3"), -1);
  const t3 = task(g, "p1");
  act(g, "p1", "claim", { task: t3.id, victim: "p0" }, 4000);
  const c3 = g.rounds[0].claims[2];
  assert.throws(
    () => act(g, "p0", "protest", { claim: c3.id }, 4000 + protestWindowMs + 1),
    /დრო გავიდა/,
  );
  act(g, "p0", "protest", { claim: c3.id }, 5000);
  assert.equal(due(g), 5000 + voteMs);
  assert.equal(tick(g, 5000 + voteMs), true);
  assert.equal(c3.protest!.result, "kept");
});
test("catch: target confirms; right burns the mission, wrong costs a point", () => {
  const g = started();
  const t = task(g, "p2");
  act(g, "p1", "catch", { target: "p2" });
  assert.throws(() => act(g, "p3", "catch", { target: "p2" }), /წინა დაჭერა/);
  const c = g.rounds[0].catches[0];
  assert.throws(() => act(g, "p1", "answer", { catch: c.id, right: true }), /მფლობელი/);
  act(g, "p2", "answer", { catch: c.id, right: true });
  assert.equal(score(g, "p1"), 1);
  assert.equal(t.status, "caught");
  assert.equal(c.text, t.text);
  assert.notEqual(task(g, "p2").id, t.id);
  act(g, "p3", "catch", { target: "p2" });
  act(g, "p2", "answer", { catch: g.rounds[0].catches[1].id, right: false });
  assert.equal(score(g, "p3"), -1);
  // An unanswered catch is dropped after a while.
  act(g, "p0", "catch", { target: "p1" }, 7000);
  assert.equal(tick(g, 7000 + catchMs), true);
  assert.equal(g.rounds[0].catches[2].result, "dropped");
});
test("single mode: one mission each, the round ends when all are done", () => {
  const g = started(3, { mode: "single" });
  act(g, "p0", "claim", { task: task(g, "p0").id, victim: "p1" });
  assert.equal(activeTask(g.rounds[0], "p0"), undefined, "no new mission");
  act(g, "p1", "swap", { task: task(g, "p1").id });
  assert.ok(task(g, "p1"), "a swap still deals one");
  act(g, "p0", "catch", { target: "p1" });
  act(g, "p1", "answer", { catch: g.rounds[0].catches[0].id, right: true });
  assert.equal(g.phase, "playing");
  act(g, "p2", "claim", { task: task(g, "p2").id, victim: "p0" });
  assert.equal(g.phase, "review");
  assert.ok(view(g, "p0", all(g)).rounds[0].tasks.every((t) => t.text));
});
test("time runs out: open missions expire, host runs the next round and finishes", () => {
  const g = started(3, { minutes: 1 });
  assert.equal(tick(g, 1000 + 59999), false);
  assert.equal(tick(g, 1000 + 60000), true);
  assert.equal(g.phase, "review");
  assert.ok(g.rounds[0].tasks.every((t) => t.status === "expired"));
  assert.throws(() => act(g, "p1", "next"), /მასპინძელი/);
  act(g, "p0", "next", {}, 70000);
  assert.equal(g.rounds.length, 2);
  const used = new Set(g.rounds[0].tasks.map((t) => t.text));
  assert.ok(g.rounds[1].tasks.every((t) => !used.has(t.text)), "fresh missions");
  assert.throws(() => act(g, "p1", "end-round", {}, 75000), /მასპინძელი/);
  act(g, "p0", "end-round", {}, 75000);
  assert.equal(g.phase, "review");
  assert.equal(g.rounds[1].endedAt, 75000);
  act(g, "p0", "finish", {}, 80000);
  assert.equal(g.phase, "finished");
  act(g, "p0", "rematch");
  assert.equal(g.phase, "lobby");
});
test("settings are validated and stale rounds rejected", () => {
  const g = fixture();
  assert.throws(
    () => act(g, "p0", "settings", { settings: { minutes: 7, difficulty: "easy", mode: "endless" } }),
    /ხანგრძლივობა/,
  );
  act(g, "p0", "settings", { settings: { minutes: 30, difficulty: "hard", mode: "single" } });
  assert.equal(g.settings.minutes, 30);
  act(g, "p0", "start");
  assert.throws(
    () => command(g, "p1", { type: "swap", task: task(g, "p1").id, round: "old" }, all(g)),
    /რაუნდი/,
  );
});

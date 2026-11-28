import { test } from "node:test";
import assert from "node:assert/strict";
import {
  command,
  createGame,
  expire,
  ink,
  newBoard,
  publicView,
} from "../worker/games/draw/engine";
import { defaultSettings, score, teamScore, type Game } from "../src/games/draw/game";
function fixture(mode: "individual" | "teams" = "individual", count = 4) {
  const g = createGame("1234", "p0", "ანა", { ...defaultSettings, mode });
  for (let i = 1; i < count; i++)
    g.players.push({ id: `p${i}`, name: `მოთამაშე ${i}`, ready: true });
  if (mode === "teams")
    g.players.forEach((p, i) => (p.team = g.teams[i % 2].id));
  return g;
}
function act(
  g: Game,
  id: string,
  type: string,
  body: Record<string, unknown> = {},
  now = 1000,
) {
  command(
    g,
    id,
    { type, round: g.rounds.at(-1)?.id, ...body },
    new Set(g.players.map((p) => p.id)),
    now,
  );
}
test("minimum, ready, host permissions, settings validation", () => {
  const g = fixture("individual", 2);
  assert.throws(() => act(g, "p0", "start"), /მინიმუმ/);
  g.players.push({ id: "p2", name: "გ", ready: false });
  assert.throws(() => act(g, "p0", "start"), /მზადყოფნას/);
  assert.throws(
    () => act(g, "p1", "settings", { settings: defaultSettings }),
    /მასპინძელს/,
  );
  assert.throws(
    () =>
      act(g, "p0", "settings", {
        settings: { ...defaultSettings, seconds: NaN },
      }),
    /დრო/,
  );
});
test("individual: hidden word, manual winner, exactly one score, no timer, rotation", () => {
  const g = fixture();
  act(g, "p0", "start");
  const r = g.rounds[0];
  assert.ok(r.word);
  const hidden = publicView(g, "p1", new Set());
  assert.equal(hidden.rounds[0].word, undefined);
  assert.equal(hidden.rounds[0].wordId, undefined);
  assert.equal("used" in hidden, false);
  act(g, "p0", "begin");
  assert.equal(r.deadline, undefined);
  assert.throws(() => act(g, "p1", "winner", { player: "p2" }), /მხატვარი/);
  assert.throws(() => act(g, "p0", "winner", { player: "p0" }), /გამომცნობი/);
  act(g, "p0", "winner", { player: "p2" });
  assert.equal(score(g, "p2"), 1);
  assert.throws(() => act(g, "p0", "winner", { player: "p2" }));
  assert.equal(score(g, "p2"), 1);
  assert.ok(publicView(g, "p1", new Set()).rounds[0].word);
  act(g, "p0", "next");
  assert.equal(g.rounds[1].drawer, "p1");
  assert.notEqual(g.rounds[0].wordId, g.rounds[1].wordId);
  assert.throws(() => act(g, "p0", "begin", { round: r.id }));
});
test("winner draws, selected first drawer, skipped round rotates", () => {
  const g = fixture();
  g.settings.turnOrder = "winner";
  g.settings.first = "p1";
  act(g, "p0", "start");
  assert.equal(g.rounds[0].drawer, "p1");
  act(g, "p1", "begin");
  act(g, "p1", "winner", { player: "p3" });
  act(g, "p1", "next");
  assert.equal(g.rounds[1].drawer, "p3");
  act(g, "p3", "skip");
  act(g, "p3", "next");
  assert.equal(g.rounds[2].drawer, "p0");
});
test("teams: opponent word visibility, teammate secrecy, automatic team/member cycle", () => {
  const g = fixture("teams");
  act(g, "p0", "start");
  assert.ok(publicView(g, "p0", new Set()).rounds[0].word);
  assert.equal(publicView(g, "p2", new Set()).rounds[0].word, undefined);
  assert.ok(publicView(g, "p1", new Set()).rounds[0].word);
  assert.equal(publicView(g, "p1", new Set()).rounds[0].wordId, undefined);
  const expected = ["p0", "p1", "p2", "p3", "p0", "p1"];
  for (let i = 0; i < expected.length; i++) {
    const r = g.rounds.at(-1)!;
    assert.equal(r.drawer, expected[i]);
    act(g, r.drawer, "begin");
    assert.throws(() =>
      act(g, r.drawer, "winner", {
        player: g.players.find((p) => p.team !== r.team)!.id,
      }),
    );
    const teammate = g.players.find(
      (p) => p.team === r.team && p.id !== r.drawer,
    )!;
    act(g, r.drawer, "winner", { player: teammate.id });
    if (i < expected.length - 1) act(g, "p0", "next");
  }
  assert.equal(teamScore(g, g.teams[0].id), 3);
  assert.equal(teamScore(g, g.teams[1].id), 3);
});
test("server deadline is authoritative, timer closes once, finish and rematch", () => {
  const g = fixture("teams");
  act(g, "p0", "start");
  assert.equal(g.rounds[0].deadline, undefined);
  act(g, "p0", "begin", {}, 1000);
  assert.equal(g.rounds[0].deadline, 61000);
  assert.equal(expire(g, 60999), false);
  assert.equal(expire(g, 61000), true);
  assert.equal(expire(g, 61001), false);
  assert.equal(g.rounds[0].reason, "timer");
  act(g, "p0", "next");
  act(g, "p0", "finish");
  assert.equal(g.phase, "finished");
  assert.equal(g.rounds.at(-1)?.reason, "finish");
  act(g, "p0", "rematch");
  assert.equal(g.phase, "lobby");
  assert.equal(g.rounds.length, 0);
  assert.ok(g.players.slice(1).every((p) => !p.ready));
});
test("teams cannot start with unassigned players or one-member teams", () => {
  const g = fixture("teams");
  delete g.players[1].team;
  assert.throws(() => act(g, "p0", "start"));
  g.players[1].team = g.teams[0].id;
  assert.throws(() => act(g, "p0", "start"), /მინიმუმ 2/);
});
test("ink: drawer-only, normalized coordinates, packet order, dedup, undo/clear revisions", () => {
  const g = fixture();
  act(g, "p0", "start");
  act(g, "p0", "begin");
  const board = newBoard(g.rounds[0].id),
    b = {
      type: "ink",
      round: board.round,
      revision: 0,
      stroke: "abc",
      seq: 0,
      points: [[0.2, 0.3]],
      end: false,
    };
  assert.throws(() => ink(g, board, "p1", b));
  assert.throws(() => ink(g, board, "p0", { ...b, points: [[NaN, 0.3]] }));
  assert.throws(() => ink(g, board, "p0", { ...b, points: [[2, 0.3]] }));
  assert.equal(ink(g, board, "p0", b), true);
  assert.equal(ink(g, board, "p0", b), false);
  assert.throws(() => ink(g, board, "p0", { ...b, seq: 2 }));
  ink(g, board, "p0", { ...b, seq: 1, points: [[0.4, 0.5]], end: true });
  assert.equal(board.points, 2);
  ink(g, board, "p0", { ...b, type: "undo" });
  assert.equal(board.points, 0);
  assert.equal(board.revision, 1);
  assert.throws(() => ink(g, board, "p0", { ...b, stroke: "late" }));
  ink(g, board, "p0", { ...b, revision: 1, stroke: "new" });
  ink(g, board, "p0", { ...b, type: "clear", revision: 1 });
  assert.equal(board.revision, 2);
  assert.equal(board.strokes.length, 0);
});
test("offline drawer can be skipped only after grace, by host", () => {
  const g = fixture();
  g.settings.first = "p1";
  act(g, "p0", "start");
  g.players[1].offlineAt = 1000;
  const online = new Set(["p0", "p2", "p3"]);
  const b = { type: "skip", round: g.rounds[0].id };
  assert.throws(() => command(g, "p0", b, online, 15999));
  command(g, "p0", b, online, 16000);
  assert.equal(g.phase, "review");
});

test("new word costs half a point to drawer, keeps the turn, rejects duplicate requests", () => {
  const g = fixture();
  act(g, "p0", "start");
  const r = g.rounds[0],
    original = r.wordId;
  assert.throws(() => act(g, "p1", "change-word"));
  act(g, "p0", "change-word");
  assert.notEqual(r.wordId, original);
  assert.equal(g.phase, "ready");
  assert.equal(g.rounds.length, 1);
  assert.equal(score(g, "p0"), -0.5);
  assert.throws(() => act(g, "p0", "change-word"));
  assert.equal(score(g, "p0"), -0.5);
  act(g, "p0", "begin", { wordChanges: 1 });
  act(g, "p0", "change-word", { wordChanges: 1 });
  assert.equal(score(g, "p0"), -1);
  act(g, "p0", "winner", { player: "p1", wordChanges: 2 });
  assert.equal(score(g, "p1"), 1);
  assert.equal(score(g, "p0"), -1);
  assert.throws(() => act(g, "p0", "change-word", { wordChanges: 2 }));
});
test("team new word deducts only team score and never restarts the deadline", () => {
  const g = fixture("teams");
  act(g, "p0", "start");
  act(g, "p0", "begin", {}, 1000);
  const r = g.rounds[0],
    deadline = r.deadline,
    turns = structuredClone(g.teamTurns);
  act(g, "p0", "change-word", {}, 2000);
  assert.equal(r.deadline, deadline);
  assert.deepEqual(g.teamTurns, turns);
  assert.equal(teamScore(g, r.team!), -0.5);
  assert.equal(score(g, "p0"), 0);
  assert.equal(publicView(g, "p2", new Set()).rounds[0].word, undefined);
  assert.ok(publicView(g, "p1", new Set()).rounds[0].word);
  act(g, "p0", "winner", { player: "p2", wordChanges: 1 }, 3000);
  assert.equal(teamScore(g, r.team!), 0.5);
  const restored = structuredClone(g);
  assert.equal(teamScore(restored, r.team!), 0.5);
  act(g, "p0", "finish");
  act(g, "p0", "rematch");
  assert.equal(teamScore(g, r.team!), 0);
});
test("typed guesses: wrong, near miss stays private, exact match wins", () => {
  const g = fixture();
  act(g, "p0", "start");
  const r = g.rounds[0];
  r.word = "ზღვის ცხენი";
  assert.throws(() => act(g, "p1", "guess", { text: "ცხენი" }), /არ დაწყებულა/);
  act(g, "p0", "begin");
  assert.throws(() => act(g, "p0", "guess", { text: "ცხენი" }), /ვერ გამოიცნობ/);
  act(g, "p1", "guess", { text: "ცხენი" }, 2000);
  assert.throws(() => act(g, "p1", "guess", { text: "კატა" }, 2100), /მოიცადე/);
  act(g, "p2", "guess", { text: "ზღვის ცხენა" }, 2200);
  assert.equal(r.guesses?.[1].close, true);
  const seen = publicView(g, "p3", new Set());
  assert.deepEqual(seen.rounds[0].guesses?.map((x) => x.text), ["ცხენი"]);
  assert.equal(publicView(g, "p2", new Set()).rounds[0].guesses?.length, 2);
  act(g, "p3", "guess", { text: "  ზღვის-ცხენი " }, 2300);
  assert.equal(g.phase, "review");
  assert.equal(r.winner, "p3");
  assert.equal(score(g, "p3"), 1);
});
test("typed guesses in teams: only the drawer's teammates may guess", () => {
  const g = fixture("teams");
  act(g, "p0", "start");
  act(g, "p0", "begin");
  assert.throws(() => act(g, "p1", "guess", { text: "x" }), /ვერ გამოიცნობ/);
  act(g, "p2", "guess", { text: g.rounds[0].word! });
  assert.equal(g.rounds[0].winner, "p2");
});

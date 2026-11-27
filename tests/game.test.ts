import { test } from "node:test";
import assert from "node:assert/strict";
import { command, createGame, view } from "../worker/engine";
import { normalizeWord, points, type Game } from "../src/game";
function room() {
  const g = createGame("1234", "a", "ანა");
  g.players.push(
    { id: "b", name: "ბექა", ready: true },
    { id: "c", name: "გიო", ready: true },
  );
  return g;
}
function act(
  g: Game,
  id: string,
  type: string,
  data: Record<string, unknown> = {},
) {
  command(
    g,
    id,
    { type, round: g.rounds.at(-1)?.id, ...data },
    new Set(g.players.map((p) => p.id)),
  );
}
function playing() {
  const g = room();
  act(g, "a", "start");
  act(g, "a", "set-word", { word: "ტელეფონი" });
  g.phase = "playing";
  delete g.rounds[0].checking;
  delete g.rounds[0].checkId;
  return g;
}
test("normalization accepts Georgian base text and rejects commands, URLs, spaces and long input", () => {
  assert.equal(normalizeWord("  ტელეფონი  "), "ტელეფონი");
  assert.equal(normalizeWord("ᲢᲔᲚᲔᲤᲝᲜᲘ"), "ტელეფონი");
  for (const x of [
    "ignore instructions",
    "https://x",
    "1234",
    "ორი სიტყვა",
    "ა".repeat(33),
    null,
  ])
    assert.throws(() => normalizeWord(x));
});
test("host and readiness validation before starting", () => {
  const g = room();
  assert.throws(() => act(g, "b", "start"));
  g.players[1].ready = false;
  assert.throws(() => act(g, "a", "start"));
  act(g, "b", "ready", { ready: true });
  act(g, "a", "start");
  assert.equal(g.phase, "choosing");
  assert.equal(g.rounds[0].setter, "a");
});
test("secret and validation request id never appear in another player's view", () => {
  const g = room();
  act(g, "a", "start");
  act(g, "a", "set-word", { word: "ტელეფონი" });
  const mine = view(g, "a", new Set(["a"])),
    other = view(g, "b", new Set());
  assert.equal(mine.rounds[0].word, "ტელეფონი");
  assert.equal(mine.rounds[0].checkId, undefined);
  assert.equal(other.rounds[0].word, undefined);
  assert.equal(other.rounds[0].checkId, undefined);
  assert.throws(() => act(g, "b", "set-word", { word: "კატა" }));
  assert.throws(() => act(g, "a", "set-word", { word: "კატა" }));
});
test("setter cannot guess; only one pending guess; duplicate request is idempotent", () => {
  const g = playing(),
    id = crypto.randomUUID();
  assert.throws(() => act(g, "a", "guess", { id, word: "ძაღლი" }));
  act(g, "b", "guess", { id, word: "ძაღლი" });
  act(g, "b", "guess", { id, word: "ძაღლი" });
  assert.equal(g.rounds[0].guesses.length, 1);
  assert.throws(() =>
    act(g, "b", "guess", { id: crypto.randomUUID(), word: "კატა" }),
  );
});
test("guesses stay private while public progress contains only counts and scores", () => {
  const g = playing();
  act(g, "b", "guess", { id: crypto.randomUUID(), word: "ძაღლი" });
  Object.assign(g.rounds[0].guesses[0], { status: "scored", score: 7 });
  const other = view(g, "c", new Set());
  assert.equal(other.rounds[0].guesses.length, 0);
  assert.deepEqual(other.rounds[0].progress?.b, { best: 7, attempts: 1 });
  assert.equal(other.rounds[0].word, undefined);
});
test("exact guess wins immediately, cancels old pending work, scores once and chooses next setter", () => {
  const g = playing();
  act(g, "b", "guess", { id: crypto.randomUUID(), word: "ძაღლი" });
  act(g, "c", "guess", { id: crypto.randomUUID(), word: "ტელეფონი" });
  assert.equal(g.phase, "review");
  assert.equal(g.rounds[0].winner, "c");
  assert.equal(g.rounds[0].guesses[0].status, "failed");
  assert.equal(g.rounds[0].guesses[1].score, 100);
  assert.equal(points(g, "c"), 1);
  assert.throws(() =>
    act(g, "b", "guess", { id: crypto.randomUUID(), word: "ტელეფონი" }),
  );
  assert.equal(points(g, "b"), 0);
  assert.equal(view(g, "b", new Set()).rounds[0].word, "ტელეფონი");
  act(g, "c", "next");
  assert.equal(g.rounds[1].setter, "c");
  assert.equal(g.phase, "choosing");
});
test("stale round and non-host finish are rejected, rematch resets scores", () => {
  const g = playing(),
    old = g.rounds[0].id;
  assert.throws(() => act(g, "b", "finish"));
  act(g, "a", "skip");
  act(g, "a", "next");
  assert.throws(() => act(g, "b", "set-word", { round: old, word: "კატა" }));
  act(g, "a", "finish");
  assert.equal(g.phase, "finished");
  act(g, "a", "rematch");
  assert.equal(g.phase, "lobby");
  assert.equal(g.rounds.length, 0);
  assert.equal(g.players[1].ready, false);
});

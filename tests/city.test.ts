import test from "node:test";
import assert from "node:assert/strict";
import {
  alphabet,
  total,
  complete,
  reviewed,
  winners,
  type Game,
} from "../src/games/city/game";
test("ქართული ანბანი შეიცავს 33 განსხვავებულ ასოს", () => {
  assert.equal(alphabet.length, 33);
  assert.equal(new Set(alphabet).size, 33);
});
const game: Game = {
  code: "1234",
  host: "a",
  categories: ["ქალაქი", "სახელი"],
  players: [
    { id: "a", name: "ანა" },
    { id: "b", name: "ბექა" },
  ],
  phase: "review",
  used: ["თ"],
  rounds: [
    {
      letter: "თ",
      answers: { a: ["ბილისი", "ამარ"], b: ["ელავი", ""] },
      scores: { a: [10, 15], b: [10, 0] },
    },
  ],
};
test("ქულის შეჯამება, შეფასება და გამარჯვებული", () => {
  assert.equal(total(game, "a"), 25);
  assert.equal(total(game, "b"), 10);
  assert.equal(reviewed(game), true);
  assert.equal(winners(game)[0].id, "a");
  assert.equal(complete(game.rounds[0], "b", 2), false);
  const g = structuredClone(game);
  g.rounds[0].scores.a[0] = null;
  assert.equal(reviewed(g), false);
});
test("ყველა რაუნდის ქულები ცალკე და საერთო ჯამში", () => {
  const g = structuredClone(game);
  g.rounds.push({
    ...structuredClone(g.rounds[0]),
    scores: { a: [0, 5], b: [15, 15] },
  });
  assert.equal(total(g, "a"), 30);
  assert.equal(total(g, "a", 1), 5);
  assert.equal(winners(g)[0].id, "b");
  assert.equal(winners(g, 0)[0].id, "a");
});

test("ტაიმერის საზღვარი და ძველი თამაშების თავსებადობა", async () => {
  const { roundExpired, closeRound } = await import("../src/games/city/game");
  const g = structuredClone(game);
  g.phase = "playing";
  assert.equal(roundExpired(g, 1000), false);
  g.rounds[0].deadline = 2000;
  assert.equal(roundExpired(g, 1999), false);
  assert.equal(roundExpired(g, 2000), true);
  assert.equal(closeRound(g, "timer"), true);
  assert.equal(g.phase, "review");
  assert.equal(g.rounds[0].stopReason, "timer");
  assert.equal(g.rounds[0].stoppedBy, undefined);
  assert.deepEqual(g.rounds[0].scores.a, [null, null]);
  assert.deepEqual(g.rounds[0].scores.b, [null, 0]);
  g.rounds[0].scores.a[0] = 15;
  assert.equal(closeRound(g, "timer"), false);
  assert.equal(g.rounds[0].scores.a[0], 15);
  assert.equal(roundExpired(g, 3000), false);
});

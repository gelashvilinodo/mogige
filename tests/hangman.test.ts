import { test } from "node:test";
import assert from "node:assert/strict";
import {
  command,
  createGame,
  tick,
  view,
} from "../worker/games/hangman/engine";
import {
  difficulties,
  maxMisses,
  nextChooser,
  score,
  totalMisses,
  type Game,
} from "../src/games/hangman/game";
import { wordsFor } from "../src/games/hangman/words";
// Easy (6–7 letters) unless a test changes it.
function fixture(count = 3) {
  const g = createGame("1234", "p0", "ანა");
  g.settings.difficulty = "easy";
  for (let i = 1; i < count; i++) g.players.push({ id: `p${i}`, name: `მ${i}` });
  return g;
}
const all = (g: Game) => new Set(g.players.map((p) => p.id));
function act(g: Game, id: string, type: string, body: Record<string, unknown> = {}, now = 1000) {
  command(g, id, { type, round: g.rounds.at(-1)?.id, ...body }, all(g), now);
}
function started(word = "ბანანი", count = 3) {
  const g = fixture(count);
  act(g, "p0", "start");
  act(g, "p0", "word", { word });
  return g;
}
test("minimum players, host-only start, chooser picks", () => {
  const g = fixture(2);
  assert.throws(() => act(g, "p0", "start"), /მინიმუმ 3/);
  g.players.push({ id: "p2", name: "გ" });
  assert.throws(() => act(g, "p1", "start"), /მასპინძელი/);
  act(g, "p0", "start");
  assert.equal(g.phase, "choosing");
  assert.equal(g.rounds[0].chooser, "p0");
  assert.throws(() => act(g, "p1", "word", { word: "ბანანი" }), /სხვა/);
  assert.throws(() => act(g, "p0", "word", { word: "cat" }), /ქართული/);
  assert.throws(() => act(g, "p0", "word", { word: "ზღვის ცხენი" }), /ერთი სიტყვა/);
  assert.throws(() => act(g, "p0", "word", { word: "კატა" }), /6–7 ასო/);
  act(g, "p0", "word", { word: "  ბანანი " });
  assert.equal(g.phase, "playing");
  assert.equal(g.rounds[0].turn, "p1");
});
test("word is hidden from guessers until the round ends", () => {
  const g = started();
  assert.equal(view(g, "p1", all(g)).rounds[0].word, undefined);
  assert.equal(view(g, "p0", all(g)).rounds[0].word, "ბანანი");
  assert.deepEqual(view(g, "p1", all(g)).rounds[0].mask, Array(6).fill(null));
});
test("a right letter keeps the turn; only a miss passes it on", () => {
  const g = started();
  assert.deepEqual(g.rounds[0].order, ["p1", "p2"]);
  act(g, "p1", "letter", { letter: "ა" });
  assert.deepEqual(g.rounds[0].mask, [null, "ა", null, "ა", null, null]);
  assert.equal(g.rounds[0].turn, "p1", "hit: same player again");
  assert.throws(() => act(g, "p2", "letter", { letter: "ბ" }), /ჯერი/);
  assert.throws(() => act(g, "p1", "letter", { letter: "ა" }), /უკვე/);
  act(g, "p1", "letter", { letter: "ბ" });
  assert.equal(g.rounds[0].turn, "p1");
  act(g, "p1", "letter", { letter: "გ" });
  assert.equal(g.rounds[0].turn, "p2", "miss: next player");
  act(g, "p2", "letter", { letter: "ნ" });
  act(g, "p2", "letter", { letter: "ი" });
  assert.equal(g.phase, "review");
  assert.equal(g.rounds[0].winner, "p2");
  assert.equal(g.rounds[0].reason, "letters");
  assert.equal(score(g, "p2"), 1);
  // Winner picks next.
  assert.equal(nextChooser(g), "p2");
  assert.throws(() => act(g, "p1", "next"), /მომფიქრებელი/);
  act(g, "p2", "next");
  assert.equal(g.rounds[1].chooser, "p2");
});
test("one shared drawing: seven misses in total and everyone loses", () => {
  const g = started();
  const wrong = [..."გდევზთკ"];
  wrong.slice(0, 6).forEach((letter, i) =>
    act(g, i % 2 ? "p2" : "p1", "letter", { letter }),
  );
  const r = g.rounds[0];
  assert.deepEqual(r.misses, { p1: 3, p2: 3 });
  assert.equal(totalMisses(r), 6);
  assert.equal(g.phase, "playing");
  assert.deepEqual(r.out, {}, "nobody is out on their own");
  act(g, "p1", "letter", { letter: "კ" });
  assert.equal(g.phase, "review");
  assert.equal(r.winner, "p0");
  assert.equal(r.reason, "hanged");
  assert.equal(score(g, "p0"), 1);
  // The chooser won, so they pick the next word again.
  assert.equal(nextChooser(g), "p0");
});
test("full word: anyone alive, any time; wrong word eliminates", () => {
  const g = started("ბანანი", 4);
  assert.equal(g.rounds[0].turn, "p1");
  act(g, "p3", "solve", { word: "ლიმონი" });
  assert.equal(g.rounds[0].out.p3, "wrong-word");
  assert.throws(() => act(g, "p3", "solve", { word: "ბანანი" }), /აღარ/);
  act(g, "p1", "letter", { letter: "გ" });
  act(g, "p2", "letter", { letter: "დ" });
  assert.equal(g.rounds[0].turn, "p1", "eliminated player is skipped");
  act(g, "p2", "solve", { word: "ბანანი" });
  assert.equal(g.rounds[0].winner, "p2");
  assert.equal(g.rounds[0].reason, "word");
  assert.equal(view(g, "p1", all(g)).rounds[0].word, "ბანანი");
});
test("turn order changes every round so everyone gets to go first", () => {
  const g = started("ბანანი", 4);
  assert.deepEqual(g.rounds[0].order, ["p1", "p2", "p3"]);
  act(g, "p2", "solve", { word: "ბანანი" });
  act(g, "p2", "next");
  act(g, "p2", "word", { word: "ლიმონი" });
  // p1 went first last time; p0 never has.
  assert.deepEqual(g.rounds[1].order, ["p0", "p1", "p3"]);
  assert.equal(g.rounds[1].turn, "p0");
  act(g, "p0", "solve", { word: "ლიმონი" });
  act(g, "p0", "next");
  act(g, "p0", "word", { word: "ბანანი" });
  assert.deepEqual(g.rounds[2].order, ["p2", "p3", "p1"]);
});
test("timer and offline players skip the turn without a miss", () => {
  const g = fixture();
  act(g, "p0", "settings", { settings: { seconds: 15, difficulty: "easy" } });
  act(g, "p0", "start");
  act(g, "p0", "word", { word: "ბანანი" }, 1000);
  assert.equal(tick(g, all(g), 15999), false);
  assert.equal(tick(g, all(g), 16000), true);
  assert.equal(g.rounds[0].turn, "p2");
  assert.equal(g.rounds[0].misses.p1, undefined);
  const g2 = started();
  const online = new Set(["p0", "p2"]);
  // Reconnecting (no offlineAt yet) is never skipped, even on a long turn.
  assert.equal(tick(g2, online, 999999), false);
  g2.players[1].offlineAt = 5000;
  assert.equal(tick(g2, online, 5000 + 14999), false);
  assert.equal(tick(g2, online, 5000 + 15000), true);
  assert.equal(g2.rounds[0].turn, "p2");
  // A player who left the room is skipped at once.
  const g3 = started();
  assert.equal(tick(g3, all(g3), 1000, new Set(["p0", "p2"])), true);
  assert.equal(g3.rounds[0].turn, "p2");
});
test("difficulty sets the word length: easy 6–7, medium 8–9, hard 10+", () => {
  const g = createGame("1234", "p0", "ანა");
  g.players.push({ id: "p1", name: "ბ" }, { id: "p2", name: "გ" });
  assert.equal(g.settings.difficulty, "medium");
  assert.throws(
    () => act(g, "p0", "settings", { settings: { seconds: 0, difficulty: "x" } }),
    /სირთულე/,
  );
  act(g, "p0", "start");
  assert.throws(() => act(g, "p0", "word", { word: "ბანანი" }), /8–9 ასო/);
  assert.throws(() => act(g, "p0", "word", { word: "კალკულატორი" }), /8–9 ასო/);
  act(g, "p0", "word", { word: "პინგვინი" });
  act(g, "p0", "finish");
  act(g, "p0", "rematch");
  act(g, "p0", "settings", { settings: { seconds: 0, difficulty: "hard" } });
  act(g, "p0", "start");
  assert.throws(() => act(g, "p0", "word", { word: "პინგვინი" }), /10\+ ასო/);
  act(g, "p0", "word", { word: "კალკულატორი" });
  assert.equal(g.phase, "playing");
});
test("suggested words are single words in each difficulty's range", () => {
  for (const d of ["easy", "medium", "hard"] as const) {
    const list = wordsFor(d), { min, max } = difficulties[d];
    assert.ok(list.length >= 40, `${d}: ${list.length}`);
    for (const w of list) {
      assert.match(w, /^[ა-ჰ]+$/);
      assert.ok(w.length >= min && w.length <= max, w);
    }
  }
});
test("host can pass choosing, finish and rematch", () => {
  const g = fixture();
  act(g, "p0", "start");
  act(g, "p0", "pass-choice");
  assert.equal(g.rounds[0].chooser, "p1");
  assert.throws(() => act(g, "p2", "pass-choice"), /მასპინძელი/);
  act(g, "p0", "finish");
  assert.equal(g.phase, "finished");
  assert.equal(g.rounds.length, 0);
  act(g, "p0", "rematch");
  assert.equal(g.phase, "lobby");
});
test("stale round ids are rejected", () => {
  const g = started();
  assert.throws(
    () => command(g, "p1", { type: "letter", letter: "ა", round: "old" }, all(g)),
    /რაუნდი/,
  );
});

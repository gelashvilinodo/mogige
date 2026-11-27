// Optional paid semantic regression: npx tsx tests/semantic-ai.ts
// Uses the local secret privately; checks relationships rather than fixed percentages.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { evaluate } from "../worker/anthropic";
const line = readFileSync(".dev.vars", "utf8").split(/\r?\n/).find(x => /^\s*ANTHROPIC_API_KEY\s*=/.test(x));
let key = line?.slice(line.indexOf("=") + 1).trim() || "";
if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1, -1);
if (!key) throw Error("Local ANTHROPIC_API_KEY is missing");
const cases = [
  ["ფარშევანგი", "ცხოველი"], ["ფარშევანგი", "ფრინველი"],
  ["ფარშევანგი", "მრავალფეროვანი"], ["ფარშევანგი", "ჭრელი"],
  ["ფარშევანგი", "დიდი"], ["ფარშევანგი", "ტელეფონი"],
  ["პინგვინი", "ცხოველი"], ["პინგვინი", "ფრინველი"],
  ["ლიმონი", "მჟავე"], ["ლიმონი", "ტკბილი"],
  ["ცეცხლი", "ცხელი"], ["ცეცხლი", "ცივი"],
  ["ზებრა", "ზოლიანი"], ["ზებრა", "ჯღბრჭყ"],
] as const;
const scores = new Map<string, number>();
let cost = 0;
for (let i = 0; i < cases.length; i += 3) {
  await Promise.all(cases.slice(i, i + 3).map(async ([target, guess]) => {
    const result = await evaluate({ ANTHROPIC_API_KEY: key }, "score", target, guess);
    cost += result.cost;
    console.log(JSON.stringify({ target, guess, ...result.result }));
    if (guess === "ჯღბრჭყ") assert.equal(result.result.valid, false);
    else { assert.equal(result.result.valid, true); scores.set(`${target}:${guess}`, result.result.score); }
  }));
}
const score = (target: string, guess: string) => scores.get(`${target}:${guess}`)!;
for (const target of ["ფარშევანგი", "პინგვინი"]) {
  assert.ok(score(target, "ფრინველი") >= score(target, "ცხოველი") + 15, `${target}: immediate category must outrank broad ancestor`);
}
assert.ok(score("ფარშევანგი", "მრავალფეროვანი") >= 65);
assert.ok(score("ფარშევანგი", "ჭრელი") > score("ფარშევანგი", "დიდი"));
assert.ok(score("ფარშევანგი", "ტელეფონი") <= 9);
assert.ok(score("ლიმონი", "მჟავე") >= 65);
assert.ok(score("ლიმონი", "მჟავე") > score("ლიმონი", "ტკბილი"));
assert.ok(score("ცეცხლი", "ცხელი") >= 65);
assert.ok(score("ცეცხლი", "ცივი") <= 9);
assert.ok(score("ზებრა", "ზოლიანი") >= 75);
console.log(JSON.stringify({ result: "PASS", estimatedCostUsd: cost / 1_000_000 }));

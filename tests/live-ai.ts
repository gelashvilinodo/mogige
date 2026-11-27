import { readFileSync } from "node:fs";
import { evaluate } from "../worker/anthropic";
const raw = readFileSync(".dev.vars", "utf8"),
  line = raw.split(/\r?\n/).find((x) => /^\s*ANTHROPIC_API_KEY\s*=/.test(x));
let key = line?.slice(line.indexOf("=") + 1).trim() || "";
if (
  (key.startsWith('"') && key.endsWith('"')) ||
  (key.startsWith("'") && key.endsWith("'"))
)
  key = key.slice(1, -1);
if (!key)
  throw Error(
    "Add ANTHROPIC_API_KEY to .dev.vars first. Never paste it into chat.",
  );
let total = 0;
for (const guess of [
  "ძაღლი",
  "ტექნიკა",
  "სმარტფონი",
  "კომპიუტერი",
  "ბანანი",
  "ჯღბრჭყ",
]) {
  const { result, cost } = await evaluate(
    { ANTHROPIC_API_KEY: key },
    "score",
    "ტელეფონი",
    guess,
  );
  total += cost;
  console.log(
    JSON.stringify({
      target: "ტელეფონი",
      guess,
      ...result,
      costMicroUsd: cost,
    }),
  );
}
console.log(JSON.stringify({ totalEstimatedUsd: total / 1000000 }));

// Paid probe used while tuning the scoring prompt: npx tsx tests/semantic-probe.ts
// Prints a table of scores; no assertions.
import { readFileSync } from "node:fs";
import { evaluate } from "../worker/anthropic";
const line = readFileSync(process.env.DEV_VARS || ".dev.vars", "utf8").split(/\r?\n/).find(x => /^\s*ANTHROPIC_API_KEY\s*=/.test(x));
let key = line?.slice(line.indexOf("=") + 1).trim() || "";
if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1, -1);
const sets: Record<string, string[]> = {
  ბანანი: ["ყვითელი", "ტკბილი", "ხილი", "მაიმუნი", "ვაშლი", "მოხრილი", "საჭმელი", "მანქანა"],
  მზე: ["ცხელი", "ყვითელი", "ვარსკვლავი", "ცა", "მთვარე", "სინათლე", "ნათელი", "ფეხსაცმელი"],
  თოვლი: ["თეთრი", "ცივი", "ზამთარი", "ყინული", "წვიმა", "ფიფქი", "ცხელი", "კატა"],
  დანა: ["ჭრა", "ბასრი", "ჩანგალი", "სამზარეულო", "ტარი", "იარაღი", "კოვზი", "ღრუბელი"],
  ქოლგა: ["წვიმა", "სველი", "ჩრდილი", "ხელი", "სახელური", "ქუდი", "გაშლა", "ძაღლი"],
  ფეხბურთი: ["ბურთი", "კარი", "გოლი", "სპორტი", "კალათბურთი", "მოედანი", "გუნდი", "წიგნი"],
};
const cases = Object.entries(sets).flatMap(([t, gs]) => gs.map(g => [t, g] as const));
let cost = 0; const out: string[] = [];
for (let i = 0; i < cases.length; i += 6) {
  await Promise.all(cases.slice(i, i + 6).map(async ([t, g]) => {
    const { result, cost: c } = await evaluate({ ANTHROPIC_API_KEY: key }, "score", t, g);
    cost += c; out.push(`${t}\t${g}\t${result.valid ? result.score : "INVALID"}`);
  }));
}
out.sort(); console.log(out.join("\n")); console.log("cost USD", cost / 1e6);

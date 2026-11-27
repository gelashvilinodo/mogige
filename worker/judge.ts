import { DurableObject } from "cloudflare:workers";
import { normalizeWord } from "../src/game";
import {
  reserveBudget,
  RESERVE_MICRO_USD as RESERVE,
  type Ledger,
} from "./budget";
import { evaluate, type JudgeEnv, type Evaluation } from "./anthropic";
export type { JudgeEnv, Evaluation } from "./anthropic";
const MODEL = "claude-haiku-5-5",
  PROMPT_VERSION = "v1";
export class WordJudge extends DurableObject<JudgeEnv> {
  inflight = new Map<string, Promise<Evaluation>>();
  constructor(ctx: DurableObjectState, env: JudgeEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS evaluations (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    );
  }
  async fetch(req: Request): Promise<Response> {
    try {
      const b = (await req.json()) as {
        mode: "validate" | "score";
        target: string;
        guess?: string;
      };
      if (!["validate", "score"].includes(b.mode))
        throw Error("არასწორი მოთხოვნა");
      const target = normalizeWord(b.target),
        guess = b.mode === "score" ? normalizeWord(b.guess) : undefined;
      const key = JSON.stringify([
        MODEL,
        PROMPT_VERSION,
        b.mode,
        target,
        guess || "",
      ]);
      const job = await this.ctx.blockConcurrencyWhile(async () => {
        try {
          const cached = this.ctx.storage.sql
            .exec<{ value: string }>(
              "SELECT value FROM evaluations WHERE key=?",
              key,
            )
            .toArray()[0];
          if (cached)
            return {
              promise: Promise.resolve(JSON.parse(cached.value) as Evaluation),
            };
          const running = this.inflight.get(key);
          if (running) return { promise: running };
          if (!this.env.ANTHROPIC_API_KEY?.trim())
            throw Error("AI-ის გასაღები ჯერ არ არის დამატებული");
          if (this.inflight.size >= 8)
            throw Error("შეფასებები მუშავდება. ცოტა ხანში სცადე.");
          const ledger = reserveBudget(
            await this.ctx.storage.get<Ledger>("ledger"),
            Number(this.env.AI_TOTAL_BUDGET_USD || "4"),
            Number(this.env.AI_DAILY_REQUEST_LIMIT || "1000"),
          );
          await this.ctx.storage.put("ledger", ledger);
          const promise = this.run(key, b.mode, target, guess).finally(() =>
            this.inflight.delete(key),
          );
          this.inflight.set(key, promise);
          return { promise };
        } catch (e) {
          return {
            error: e instanceof Error ? e.message : "შეფასება ვერ შესრულდა",
          };
        }
      });
      if ("error" in job) throw Error(job.error);
      return Response.json(await job.promise, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (e) {
      return Response.json(
        { error: e instanceof Error ? e.message : "შეფასება ვერ შესრულდა" },
        { status: 503 },
      );
    }
  }
  async run(
    key: string,
    mode: "validate" | "score",
    target: string,
    guess?: string,
  ): Promise<Evaluation> {
    // A failed or interrupted request keeps its conservative reservation charged
    // to the app ledger. Restarting the Worker cannot reset the spending cap.
    const { result, cost } = await evaluate(this.env, mode, target, guess);
    await this.ctx.blockConcurrencyWhile(async () => {
      const ledger = (await this.ctx.storage.get<{
        spent: number;
        day: string;
        count: number;
      }>("ledger"))!;
      ledger.spent = Math.max(0, ledger.spent - RESERVE + cost);
      await this.ctx.storage.put("ledger", ledger);
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO evaluations(key,value) VALUES (?,?)",
        key,
        JSON.stringify(result),
      );
    });
    return result;
  }
}

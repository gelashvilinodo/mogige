import { HubRoom, type HubEnv } from "./hub";
import { DrawingRoom } from "./games/draw/index";
import { CityRoom } from "./games/city/index";
import { HangmanRoom } from "./games/hangman/index";
import { MissionRoom } from "./games/mission/index";
export { HubRoom, DrawingRoom, CityRoom, HangmanRoom, MissionRoom };
import { managedRequest } from "./managed";
import { DurableObject } from "cloudflare:workers";
import type { Game } from "../src/game";
import { words } from "../src/words";
import { command, createGame, name, ensure, view } from "./engine";
import { WordJudge, type JudgeEnv, type Evaluation } from "./judge";
export { WordJudge };
interface Env extends JudgeEnv, HubEnv {
  ROOMS: DurableObjectNamespace<GameRoom>;
  JUDGES: DurableObjectNamespace<WordJudge>;
  ASSETS: Fetcher;
}
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const message = (e: unknown) =>
  e instanceof Error ? e.message : "მოთხოვნა ვერ შესრულდა";
const known = new Set(
  words.map((w) => w.text).filter((w) => /^[ა-ჰ]{2,32}$/.test(w)),
);
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    if (!u.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (
      (req.headers.get("Origin") && req.headers.get("Origin") !== u.origin) ||
      req.headers.get("Sec-Fetch-Site") === "cross-site"
    )
      return json({ error: "მოთხოვნა დაუშვებელია" }, 403);
    if (u.pathname === "/api/status" && req.method === "GET")
      return json({ aiConfigured: !!env.ANTHROPIC_API_KEY?.trim() });
    try {
      if (u.pathname === "/api/hub/create" && req.method === "POST") {
        const body = await req.text();
        if (body.length > 1024) return json({ error: "მოთხოვნა ძალიან დიდია" }, 413);
        for (let i = 0; i < 30; i++) {
          const code = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
          const res = await env.HUBS.get(env.HUBS.idFromName(code)).fetch(new Request(`${u.origin}/init?code=${code}`, { method: "POST", body }));
          if (res.status !== 409) return res;
        }
        return json({ error: "თავისუფალი ოთახი ვერ მოიძებნა" }, 503);
      }
      const hub = u.pathname.match(/^\/api\/hub\/rooms\/(\d{4})(\/join|\/socket)$/);
      const play = u.pathname.match(/^\/api\/play\/(axlos|draw|city|hangman|mission)\/rooms\/(\d{4})\/socket$/);
      if (hub || play) {
        if (req.method !== "GET" && req.method !== "POST") return json({ error: "მეთოდი დაუშვებელია" }, 405);
        const code = hub ? hub[1] : play![2];
        u.pathname = hub ? hub[2] : `/play/${play![1]}`;
        return env.HUBS.get(env.HUBS.idFromName(code)).fetch(new Request(u, req));
      }
      if (u.pathname === "/api/create" && req.method === "POST") {
        const body = await req.text();
        if (body.length > 1024)
          return json({ error: "მოთხოვნა ძალიან დიდია" }, 413);
        for (let i = 0; i < 30; i++) {
          const code = String(
            1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000),
          );
          const response = await env.ROOMS.get(
            env.ROOMS.idFromName(code),
          ).fetch(
            new Request(`${u.origin}/init?code=${code}`, {
              method: "POST",
              body,
            }),
          );
          if (response.status !== 409) return response;
        }
        return json(
          { error: "თავისუფალი ოთახი ვერ მოიძებნა. სცადე ხელახლა." },
          503,
        );
      }
      const m = u.pathname.match(/^\/api\/rooms\/(\d{4})(\/join|\/socket)?$/);
      if (!m) return json({ error: "ვერ მოიძებნა" }, 404);
      if (!["GET", "POST"].includes(req.method))
        return json({ error: "მეთოდი დაუშვებელია" }, 405);
      u.pathname = m[2] || "/info";
      return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(
        new Request(u, req),
      );
    } catch {
      return json({ error: "კავშირი ვერ დამყარდა. სცადე ხელახლა." }, 500);
    }
  },
};
export class GameRoom extends DurableObject<Env> {
  game?: Game;
  tokens: Record<string, string> = {};
  rates = new Map<string, { at: number; count: number }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.game = await ctx.storage.get("game");
      this.tokens = (await ctx.storage.get("tokens")) || {};
      // An evicted process cannot resume its in-flight API calls. Preserve all
      // finished scores and allow failed requests to be retried explicitly.
      if (this.game) {
        let changed = false;
        for (const r of this.game.rounds) {
          if (r.checking) {
            delete r.checking;
            delete r.checkId;
            delete r.word;
            changed = true;
          }
          for (const guess of r.guesses)
            if (guess.status === "pending") {
              guess.status = "failed";
              guess.message = "შეფასება შეწყდა. სცადე ხელახლა.";
              changed = true;
            }
        }
        if (changed) await ctx.storage.put("game", this.game);
      }
    });
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }
  sockets() {
    return this.ctx
      .getWebSockets()
      .filter(
        (ws) => ws.readyState === 1 && !ws.deserializeAttachment()?.retired,
      );
  }
  online() {
    return new Set<string>(
      this.sockets().map((ws) => ws.deserializeAttachment().id),
    );
  }
  send(ws: WebSocket, data: unknown) {
    try {
      ws.send(JSON.stringify(data));
    } catch {}
  }
  sendState(ws: WebSocket) {
    if (this.game)
      this.send(ws, {
        type: "state",
        game: view(this.game, ws.deserializeAttachment().id, this.online()),
        serverNow: Date.now(),
      });
  }
  broadcast() {
    for (const ws of this.sockets()) this.sendState(ws);
  }
  playerError(id: string, error: string) {
    for (const ws of this.sockets())
      if (ws.deserializeAttachment().id === id)
        this.send(ws, { type: "error", error });
  }
  async schedule() {
    if (!this.game) return;
    const deadlines = [this.game.expiresAt];
    if (this.game.hostMissingAt !== undefined && this.online().size)
      deadlines.push(this.game.hostMissingAt + 15000);
    await this.ctx.storage.setAlarm(
      Math.max(Date.now() + 1, Math.min(...deadlines)),
    );
  }
  async save(touch = true) {
    if (!this.game) return;
    if (touch) this.game.expiresAt = Date.now() + 86400000;
    await this.ctx.storage.put({ game: this.game, tokens: this.tokens });
    await this.schedule();
  }
  async check() {
    const g = this.game;
    if (!g) return;
    if (Date.now() >= g.expiresAt) {
      for (const ws of this.sockets()) {
        this.send(ws, { type: "expired" });
        ws.close(1000, "expired");
      }
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.deleteAlarm();
      this.game = undefined;
      this.tokens = {};
      return;
    }
    const online = this.online();
    if (g.managed) return;
    let changed = false;
    if (!online.has(g.host)) {
      if (g.hostMissingAt === undefined) {
        g.hostMissingAt = Date.now();
        changed = true;
      }
      if (online.size && Date.now() >= g.hostMissingAt + 15000) {
        g.host = g.players.find((p) => online.has(p.id))!.id;
        delete g.hostMissingAt;
        changed = true;
      }
    } else if (g.hostMissingAt !== undefined) {
      delete g.hostMissingAt;
      changed = true;
    }
    if (changed) {
      g.version++;
      await this.save(false);
      this.broadcast();
    }
  }
  async fetch(req: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.check();
        const u = new URL(req.url);
        const managed = await managedRequest(req, this, this.ctx);
        if (managed) return managed;
        if (u.pathname === "/init" && req.method === "POST") {
          if (this.game) return json({}, 409);
          const b = (await req.json()) as { name: unknown };
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.game = createGame(u.searchParams.get("code") || "", id, b.name);
          this.tokens = { [token]: id };
          await this.save();
          return json({ id, token, code: this.game.code });
        }
        if (!this.game)
          return json({ error: "ოთახი აღარ არსებობს ან კოდი არასწორია" }, 404);
        if (u.pathname === "/info" && req.method === "GET")
          return json({
            phase: this.game.phase,
            count: this.game.players.length,
          });
        if (u.pathname === "/join" && req.method === "POST") {
          ensure(
            this.game.phase === "lobby",
            "თამაში უკვე დაიწყო. ახალი მოთამაშე ლობიში დაბრუნების შემდეგ შემოვა.",
          );
          ensure(
            this.game.players.length < 30,
            "ოთახი სავსეა — მაქსიმუმ 30 მოთამაშე",
          );
          const raw = await req.text();
          ensure(raw.length <= 1024, "მოთხოვნა ძალიან დიდია");
          const playerName = name(JSON.parse(raw).name),
            id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.game.players.push({ id, name: playerName, ready: false });
          this.tokens[token] = id;
          this.game.version++;
          await this.save();
          this.broadcast();
          return json({ id, token, code: this.game.code });
        }
        if (
          u.pathname === "/socket" &&
          req.headers.get("Upgrade")?.toLowerCase() === "websocket"
        ) {
          const id = this.tokens[u.searchParams.get("token") || ""];
          if (!id || !this.game.players.some((p) => p.id === id))
            return json({ error: "ხელახლა შემოდი ოთახში" }, 401);
          for (const old of this.sockets())
            if (old.deserializeAttachment().id === id) {
              old.serializeAttachment({ id, retired: true });
              old.close(4001, "replaced");
            }
          const pair = new WebSocketPair();
          this.ctx.acceptWebSocket(pair[1]);
          pair[1].serializeAttachment({ id });
          delete this.game.players.find((p) => p.id === id)!.offlineAt;
          await this.check();
          await this.save(false);
          this.broadcast();
          return new Response(null, { status: 101, webSocket: pair[0] });
        }
        return json({ error: "ვერ მოიძებნა" }, 404);
      } catch (e) {
        return json({ error: message(e) }, 400);
      }
    });
  }
  async judge(
    mode: "validate" | "score",
    target: string,
    guess?: string,
  ): Promise<Evaluation> {
    const res = await this.env.JUDGES.get(
      this.env.JUDGES.idFromName("haiku-v1"),
    ).fetch(
      new Request("https://judge/internal", {
        method: "POST",
        body: JSON.stringify({ mode, target, guess }),
      }),
    );
    const data = (await res.json()) as Evaluation & { error?: string };
    if (!res.ok) throw Error(data.error || "შეფასება ვერ შესრულდა");
    return data;
  }
  async resolveWord(
    roundId: string,
    checkId: string,
    word: string,
    setter: string,
  ) {
    let result: Evaluation | undefined,
      error = "";
    try {
      result = known.has(word)
        ? { valid: true, score: 0 }
        : await this.judge("validate", word);
    } catch (e) {
      error = message(e);
    }
    await this.ctx.blockConcurrencyWhile(async () => {
      const g = this.game,
        r = g?.rounds.at(-1);
      if (
        !g ||
        g.phase !== "choosing" ||
        r?.id !== roundId ||
        r.checkId !== checkId
      )
        return;
      delete r.checking;
      delete r.checkId;
      if (result?.valid) {
        g.phase = "playing";
        r.startedAt = Date.now();
      } else {
        delete r.word;
        this.playerError(
          setter,
          error || "ეს სიტყვა ვერ ამოვიცანით. აირჩიე სხვა ქართული სიტყვა.",
        );
      }
      g.version++;
      await this.save();
      this.broadcast();
    });
  }
  async resolveGuess(
    roundId: string,
    guessId: string,
    target: string,
    text: string,
  ) {
    let result: Evaluation | undefined,
      error = "";
    try {
      result = await this.judge("score", target, text);
    } catch (e) {
      error = message(e);
    }
    await this.ctx.blockConcurrencyWhile(async () => {
      const g = this.game,
        r = g?.rounds.at(-1);
      if (!g || g.phase !== "playing" || r?.id !== roundId) return;
      const guess = r.guesses.find((x) => x.id === guessId);
      if (!guess || guess.status !== "pending") return;
      if (error) {
        guess.status = "failed";
        guess.message = error;
      } else if (!result?.valid) {
        guess.status = "invalid";
        guess.message = "ეს სიტყვა ვერ ამოვიცანით. სცადე სხვა სიტყვა.";
      } else {
        guess.status = "scored";
        guess.score = result.score;
      }
      g.version++;
      await this.save();
      this.broadcast();
    });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    let work: (() => Promise<void>) | undefined;
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (ws.deserializeAttachment()?.retired) return;
        ensure(
          typeof data === "string" && data.length <= 4096,
          "მოთხოვნა ძალიან დიდია",
        );
        const id = ws.deserializeAttachment().id,
          now = Date.now(),
          rate = this.rates.get(id);
        if (!rate || now - rate.at >= 1000)
          this.rates.set(id, { at: now, count: 1 });
        else {
          rate.count++;
          ensure(rate.count <= 10, "ცოტა მოიცადე და სცადე ხელახლა");
        }
        await this.check();
        if (!this.game) return;
        const b = JSON.parse(data);
        if (this.game?.managed && b.type === "remove") throw Error("მოთამაშეების მართვა საერთო ოთახიდან შეგიძლია");
        ensure(b && typeof b.type === "string", "არასწორი მოქმედება");
        if (b.type === "sync") {
          this.sendState(ws);
          return;
        }
        const g = structuredClone(this.game);
        command(g, id, b, this.online());
        g.version++;
        this.game = g;
        const r = g.rounds.at(-1);
        if (b.type === "set-word" && r?.checking && r.checkId && r.word) {
          const { id: roundId, checkId, word, setter } = r;
          work = () => this.resolveWord(roundId, checkId, word, setter);
        }
        if (b.type === "guess" && g.phase === "playing" && r?.word) {
          const guess = r.guesses.find((x) => x.id === b.id);
          if (guess?.status === "pending") {
            const roundId = r.id,
              target = r.word;
            work = () =>
              this.resolveGuess(roundId, guess.id, target, guess.text);
          }
        }
        if (b.type === "remove") {
          for (const [token, pid] of Object.entries(this.tokens))
            if (pid === b.player) delete this.tokens[token];
          for (const target of this.sockets())
            if (target.deserializeAttachment().id === b.player) {
              this.send(target, { type: "removed" });
              target.serializeAttachment({ id: b.player, retired: true });
              target.close(4003, "removed");
            }
        }
        await this.save();
        this.broadcast();
      } catch (e) {
        this.send(ws, { type: "error", error: message(e) });
      }
    });
    // Never hold the room gate during a paid network call. An exact answer from
    // another player can win immediately while an older guess is being scored.
    if (work) this.ctx.waitUntil(work());
  }
  async disconnected(ws: WebSocket) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        ws.close();
      } catch {}
      if (!this.game || ws.deserializeAttachment()?.retired) return;
      const id = ws.deserializeAttachment()?.id;
      if (!this.online().has(id)) {
        const p = this.game.players.find((p) => p.id === id);
        if (p) p.offlineAt = Date.now();
        if (this.game.host === id) this.game.hostMissingAt = Date.now();
        await this.save(false);
      }
      await this.check();
      this.broadcast();
    });
  }
  async webSocketClose(ws: WebSocket) {
    await this.disconnected(ws);
  }
  async webSocketError(ws: WebSocket) {
    await this.disconnected(ws);
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      await this.check();
      await this.schedule();
    });
  }
}

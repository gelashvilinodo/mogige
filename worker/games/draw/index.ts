import { managedRequest } from "../../managed";
import { DurableObject } from "cloudflare:workers";
import type { Board, Game } from "../../../src/games/draw/game";
import {
  command,
  createGame,
  ensure,
  expire,
  ink,
  newBoard,
  playerName,
  publicView,
} from "./engine";
interface Env {
  ROOMS: DurableObjectNamespace<DrawingRoom>;
  ASSETS: Fetcher;
}
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const error = (e: unknown) =>
  e instanceof Error ? e.message : "მოთხოვნა ვერ შესრულდა";
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    if (!u.pathname.startsWith("/api/")) {
      const res = await env.ASSETS.fetch(req);
      const headers = new Headers(res.headers);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Referrer-Policy", "same-origin");
      headers.set(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      );
      return new Response(res.body, { status: res.status, headers });
    }
    if (req.headers.get("Origin") && req.headers.get("Origin") !== u.origin)
      return json({ error: "მოთხოვნა დაუშვებელია" }, 403);
    if (req.headers.get("Sec-Fetch-Site") === "cross-site")
      return json({ error: "მოთხოვნა დაუშვებელია" }, 403);
    try {
      if (u.pathname === "/api/create" && req.method === "POST") {
        const body = await req.text();
        if (body.length > 4096)
          return json({ error: "მოთხოვნა ძალიან დიდია" }, 413);
        for (let i = 0; i < 30; i++) {
          const code = String(
            1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000),
          );
          const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(
            new Request(`${u.origin}/init?code=${code}`, {
              method: "POST",
              body,
            }),
          );
          if (res.status !== 409) return res;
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
export class DrawingRoom extends DurableObject<Env> {
  game?: Game;
  board: Board = newBoard();
  tokens: Record<string, string> = {};
  inkSeq = 0;
  rates = new Map<string, { at: number; count: number }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS ink_packets (n INTEGER PRIMARY KEY, data TEXT NOT NULL)",
      );
      this.game = await ctx.storage.get("game");
      this.board = (await ctx.storage.get("board")) || newBoard();
      this.tokens = (await ctx.storage.get("tokens")) || {};
      this.inkSeq = (await ctx.storage.get<number>("checkpointSeq")) || 0;
      for (const row of ctx.storage.sql.exec<{ n: number; data: string }>(
        "SELECT n,data FROM ink_packets WHERE n > ? ORDER BY n",
        this.inkSeq,
      )) {
        const b = JSON.parse(row.data);
        if (
          b.round === this.board.round &&
          b.revision === this.board.revision
        ) {
          let stroke = this.board.strokes.find((s) => s.id === b.stroke);
          if (!stroke) {
            stroke = { id: b.stroke, points: [], seq: -1 };
            this.board.strokes.push(stroke);
          }
          stroke.points.push(...b.points);
          stroke.seq = b.seq;
          stroke.ended = b.end;
          this.board.points += b.points.length;
        }
        this.inkSeq = row.n;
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
  broadcast() {
    if (!this.game) return;
    const online = this.online();
    for (const ws of this.sockets())
      this.send(ws, {
        type: "state",
        game: publicView(this.game, ws.deserializeAttachment().id, online),
        serverNow: Date.now(),
      });
  }
  snapshot(ws?: WebSocket) {
    const msg = { type: "board", board: this.board };
    if (ws) this.send(ws, msg);
    else for (const s of this.sockets()) this.send(s, msg);
  }
  async schedule() {
    const g = this.game;
    if (!g) return;
    const deadlines = [g.expiresAt];
    if (g.phase === "playing" && g.rounds.at(-1)?.deadline)
      deadlines.push(g.rounds.at(-1)!.deadline!);
    if (g.hostMissingAt !== undefined && this.online().size)
      deadlines.push(g.hostMissingAt + 15000);
    await this.ctx.storage.setAlarm(
      Math.max(Date.now() + 1, Math.min(...deadlines)),
    );
  }
  async save(touch = true) {
    if (!this.game) return;
    if (touch) this.game.expiresAt = Date.now() + 86400000;
    await this.ctx.storage.put({
      game: this.game,
      board: this.board,
      tokens: this.tokens,
      checkpointSeq: this.inkSeq,
    });
    this.ctx.storage.sql.exec(
      "DELETE FROM ink_packets WHERE n <= ?",
      this.inkSeq,
    );
    await this.schedule();
  }
  async check() {
    if (!this.game) return;
    if (Date.now() >= this.game.expiresAt) {
      await this.destroy();
      return;
    }
    let changed = expire(this.game);
    const online = this.online();
    if (this.game.managed) {
      if (changed) { this.game.version++; await this.save(); this.broadcast(); }
      return;
    }
    if (!online.has(this.game.host)) {
      if (this.game.hostMissingAt === undefined) {
        this.game.hostMissingAt = Date.now();
        changed = true;
      }
      if (Date.now() >= this.game.hostMissingAt + 15000 && online.size) {
        this.game.host = this.game.players.find((p) => online.has(p.id))!.id;
        delete this.game.hostMissingAt;
        changed = true;
      }
    } else if (this.game.hostMissingAt !== undefined) {
      delete this.game.hostMissingAt;
      changed = true;
    }
    if (changed) {
      this.game.version++;
      await this.save(false);
      this.broadcast();
    }
  }
  async destroy() {
    for (const ws of this.sockets()) {
      this.send(ws, { type: "expired" });
      ws.close(1000, "expired");
    }
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.deleteAlarm();
    this.game = undefined;
    this.tokens = {};
    this.board = newBoard();
    this.inkSeq = 0;
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS ink_packets (n INTEGER PRIMARY KEY, data TEXT NOT NULL)",
    );
  }
  async fetch(req: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const u = new URL(req.url);
      const managed = await managedRequest(req, this, this.ctx);
      if (managed) return managed;
      try {
        await this.check();
        if (u.pathname === "/init" && req.method === "POST") {
          if (this.game) return json({}, 409);
          const b = (await req.json()) as { name: unknown; settings: unknown };
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.game = createGame(
            u.searchParams.get("code") || "",
            id,
            b.name,
            b.settings,
          );
          this.tokens = { [token]: id };
          this.board = newBoard();
          await this.save();
          return json({ id, token, code: this.game.code });
        }
        if (!this.game)
          return json({ error: "ოთახი აღარ არსებობს ან კოდი არასწორია" }, 404);
        if (u.pathname === "/info" && req.method === "GET")
          return json({
            phase: this.game.phase,
            mode: this.game.settings.mode,
            count: this.game.players.length,
          });
        if (u.pathname === "/join" && req.method === "POST") {
          ensure(
            this.game.phase === "lobby",
            "თამაში უკვე დაიწყო. ახალ მოთამაშეს ლობიში დაბრუნების შემდეგ შეეძლება შემოსვლა.",
          );
          ensure(
            this.game.players.length < 30,
            "ოთახი სავსეა — მაქსიმუმ 30 მოთამაშე",
          );
          const raw = await req.text();
          ensure(raw.length <= 1024, "მოთხოვნა ძალიან დიდია");
          const name = playerName(JSON.parse(raw).name);
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.game.players.push({ id, name, ready: false });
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
          const player = this.game.players.find((p) => p.id === id)!;
          delete player.offlineAt;
          await this.check();
          await this.save(false);
          this.broadcast();
          this.snapshot(pair[1]);
          return new Response(null, { status: 101, webSocket: pair[0] });
        }
        return json({ error: "ვერ მოიძებნა" }, 404);
      } catch (e) {
        return json({ error: error(e) }, 400);
      }
    });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (ws.deserializeAttachment()?.retired) return;
        ensure(
          typeof data === "string" && data.length <= 16000,
          "მოთხოვნა ძალიან დიდია",
        );
        const id = ws.deserializeAttachment().id;
        const bucket = this.rates.get(id),
          now = Date.now();
        if (!bucket || now - bucket.at >= 1000)
          this.rates.set(id, { at: now, count: 1 });
        else {
          bucket.count++;
          ensure(bucket.count <= 80, "ძალიან ბევრი მოქმედება — ცოტა მოიცადე");
        }
        await this.check();
        if (!this.game) return;
        const b = JSON.parse(data);
        if (this.game?.managed && b.type === "remove") throw Error("მოთამაშეების მართვა საერთო ოთახიდან შეგიძლია");
        ensure(b && typeof b.type === "string", "არასწორი მოქმედება");
        if (b.type === "sync") {
          this.send(ws, {
            type: "state",
            game: publicView(this.game, id, this.online()),
            serverNow: Date.now(),
          });
          this.snapshot(ws);
          return;
        }
        if (["ink", "undo", "clear"].includes(b.type)) {
          if (!ink(this.game, this.board, id, b)) return;
          if (b.type !== "ink") {
            await this.save();
            this.snapshot();
          } else {
            // Persist small append-only packets; checkpoint on other room changes.
            // Replaying this log restores even an unfinished stroke after eviction.
            this.ctx.storage.sql.exec(
              "INSERT INTO ink_packets(n,data) VALUES (?,?)",
              ++this.inkSeq,
              JSON.stringify({
                round: b.round,
                revision: b.revision,
                stroke: b.stroke,
                seq: b.seq,
                points: b.points,
                end: b.end,
              }),
            );
            if (this.game.expiresAt < Date.now() + 86340000) {
              this.game.expiresAt = Date.now() + 86400000;
              await this.ctx.storage.put("game", this.game);
              await this.schedule();
            }
            for (const target of this.sockets())
              this.send(target, { ...b, type: "ink" });
          }
          return;
        }
        const candidate = structuredClone(this.game);
        command(candidate, id, b, this.online());
        const previous = this.game.rounds.at(-1)?.id;
        candidate.version++;
        this.game = candidate;
        const newRound = this.game.rounds.at(-1)?.id;
        const changed = previous !== newRound || b.type === "change-word";
        if (changed) {
          const revision =
            b.type === "change-word" ? this.board.revision + 1 : 0;
          this.board = { ...newBoard(newRound), revision };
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
        if (changed) this.snapshot();
      } catch (e) {
        this.send(ws, { type: "error", error: error(e) });
        if (this.game) this.snapshot(ws);
      }
    });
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

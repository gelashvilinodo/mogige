import { DurableObject } from "cloudflare:workers";
import { managedRequest } from "../../managed";
import type { Game } from "../../../src/games/hangman/game";
import { command, ensure, tick, turnDue, view } from "./engine";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const message = (e: unknown) =>
  e instanceof Error ? e.message : "მოქმედება ვერ შესრულდა";
// Only reachable through the shared hub: the hub authenticates the player and
// creates this object with /hub-init before any socket can connect.
export class HangmanRoom extends DurableObject {
  game?: Game;
  tokens: Record<string, string> = {};
  rates = new Map<string, { at: number; count: number }>();
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.blockConcurrencyWhile(async () => {
      this.game = await ctx.storage.get("game");
      this.tokens = (await ctx.storage.get("tokens")) || {};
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
  /** Players who still hold a token; the hub revokes it when someone leaves. */
  members() {
    return new Set(Object.values(this.tokens));
  }
  send(ws: WebSocket, data: unknown) {
    try {
      ws.send(JSON.stringify(data));
    } catch {}
  }
  sendState(ws: WebSocket, online = this.online()) {
    if (this.game)
      this.send(ws, {
        type: "state",
        game: view(this.game, ws.deserializeAttachment().id, online),
        serverNow: Date.now(),
      });
  }
  broadcast() {
    const online = this.online();
    for (const ws of this.sockets()) this.sendState(ws, online);
  }
  async schedule() {
    if (!this.game) return;
    const online = this.online(),
      times = [this.game.expiresAt];
    const due = turnDue(this.game, online, this.members());
    if (due !== undefined) times.push(due);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 1, Math.min(...times)));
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
    if (tick(g, this.online(), Date.now(), this.members())) {
      g.version++;
      await this.save(false);
      this.broadcast();
    }
  }
  async fetch(req: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.check();
        const managed = await managedRequest(req, this, this.ctx);
        if (managed) return managed;
        const u = new URL(req.url);
        if (!this.game)
          return json({ error: "ოთახი აღარ არსებობს ან კოდი არასწორია" }, 404);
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
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (ws.deserializeAttachment()?.retired) return;
        ensure(
          typeof data === "string" && data.length <= 2048,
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
        ensure(b && typeof b.type === "string", "არასწორი მოქმედება");
        if (b.type === "sync") {
          this.sendState(ws);
          return;
        }
        // Work on a copy so a rejected command never leaves half a change.
        const g = structuredClone(this.game);
        command(g, id, b, this.online(), now);
        g.version++;
        this.game = g;
        await this.save();
        this.broadcast();
      } catch (e) {
        this.send(ws, { type: "error", error: message(e) });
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
        await this.save(false);
      }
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

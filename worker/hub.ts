import { DurableObject } from "cloudflare:workers";
import { gameId, games, playerName, type HubState } from "../src/hub-model";
import { createGame as semanticGame } from "./engine";
import { createGame as drawingGame } from "./games/draw/engine";
import type { GameRoom } from "./index";
import type { DrawingRoom } from "./games/draw/index";
import type { CityRoom } from "./games/city/index";
import type { HangmanRoom } from "./games/hangman/index";
import { createGame as hangmanGame } from "./games/hangman/engine";
import type { MissionRoom } from "./games/mission/index";
import { createGame as missionGame } from "./games/mission/engine";
export interface HubEnv {
  HUBS: DurableObjectNamespace<HubRoom>;
  ROOMS: DurableObjectNamespace<GameRoom>;
  DRAWROOMS: DurableObjectNamespace<DrawingRoom>;
  CITYROOMS: DurableObjectNamespace<CityRoom>;
  HANGROOMS: DurableObjectNamespace<HangmanRoom>;
  MISSIONROOMS: DurableObjectNamespace<MissionRoom>;
  ANTHROPIC_API_KEY?: string;
}
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const ensure = (condition: unknown, message: string) => {
  if (!condition) throw Error(message);
};
export class HubRoom extends DurableObject<HubEnv> {
  room?: HubState;
  tokens: Record<string, string> = {};
  rates = new Map<string, { at: number; count: number }>();
  constructor(ctx: DurableObjectState, env: HubEnv) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get("room");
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
  send(ws: WebSocket, value: unknown) {
    try {
      ws.send(JSON.stringify(value));
    } catch {}
  }
  broadcast() {
    if (!this.room) return;
    const online = this.online();
    const room = {
      ...this.room,
      players: this.room.players.map((p) => ({
        ...p,
        online: online.has(p.id),
      })),
    };
    for (const ws of this.sockets())
      this.send(ws, { type: "state", room, serverNow: Date.now() });
  }
  async save(touch = true) {
    if (!this.room) return;
    if (touch) this.room.expiresAt = Date.now() + 86400000;
    await this.ctx.storage.put({ room: this.room, tokens: this.tokens });
    await this.schedule();
  }
  async schedule() {
    if (!this.room) return;
    const times = [this.room.expiresAt];
    if (this.room.hostMissingAt && this.online().size)
      times.push(this.room.hostMissingAt + 15000);
    await this.ctx.storage.setAlarm(
      Math.max(Date.now() + 1, Math.min(...times)),
    );
  }
  gameStub(active = this.room?.active) {
    if (!active || !this.room) throw Error("თამაში არ არის არჩეული");
    const ns =
      active.game === "axlos"
        ? this.env.ROOMS
        : active.game === "draw"
          ? this.env.DRAWROOMS
          : active.game === "hangman"
            ? this.env.HANGROOMS
            : active.game === "mission"
              ? this.env.MISSIONROOMS
              : this.env.CITYROOMS;
    return ns.get(ns.idFromName(`mogige:${this.room.code}:${active.run}`));
  }
  async gameRequest(path: string, body?: unknown) {
    return this.gameStub().fetch(
      new Request(
        `https://internal${path}`,
        body === undefined
          ? {}
          : { method: "POST", body: JSON.stringify(body) },
      ),
    );
  }
  async check() {
    const room = this.room;
    if (!room) return;
    if (Date.now() >= room.expiresAt) {
      if (room.active) await this.gameRequest("/hub-close", {});
      for (const ws of this.sockets()) {
        this.send(ws, { type: "expired" });
        ws.close(4003, "expired");
      }
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.deleteAlarm();
      this.room = undefined;
      this.tokens = {};
      return;
    }
    const online = this.online();
    if (online.has(room.host)) {
      if (room.hostMissingAt) {
        delete room.hostMissingAt;
        await this.save(false);
      }
    } else {
      if (!room.hostMissingAt) {
        room.hostMissingAt = Date.now();
        await this.save(false);
      }
      if (online.size && Date.now() - room.hostMissingAt >= 15000) {
        const host = room.players.find((p) => online.has(p.id))!.id;
        if (room.active) {
          const res = await this.gameRequest("/hub-host", { host });
          ensure(res.ok, "მასპინძლის შეცვლა ვერ მოხერხდა");
        }
        room.host = host;
        delete room.hostMissingAt;
        room.version++;
        await this.save(false);
        this.broadcast();
      }
    }
  }
  async fetch(req: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        await this.check();
        const u = new URL(req.url);
        if (u.pathname === "/init" && req.method === "POST") {
          if (this.room) return json({}, 409);
          const b = (await req.json()) as { name: unknown };
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.room = {
            code: u.searchParams.get("code")!,
            host: id,
            players: [{ id, name: playerName(b.name) }],
            played: [],
            version: 0,
            expiresAt: Date.now() + 86400000,
          };
          this.tokens = { [token]: id };
          await this.save();
          return json({ id, token, code: this.room.code });
        }
        if (!this.room)
          return json({ error: "ოთახი აღარ არსებობს ან კოდი არასწორია" }, 404);
        if (u.pathname === "/join" && req.method === "POST") {
          if (this.room.active) {
            const response = await this.gameRequest("/hub-info");
            const state = (await response.json()) as { phase: string };
            ensure(
              response.ok && state.phase === "lobby",
              "თამაში მიმდინარეობს. შემოსვლა სხვა თამაშის არჩევისას შეძლებ.",
            );
          }
          ensure(
            this.room.players.length < 30,
            "ოთახი სავსეა — მაქსიმუმ 30 მოთამაშე",
          );
          const raw = await req.text();
          ensure(raw.length <= 1024, "მოთხოვნა ძალიან დიდია");
          const name = playerName(JSON.parse(raw).name),
            id = crypto.randomUUID(),
            token = crypto.randomUUID();
          const players = [...this.room.players, { id, name }],
            tokens = { ...this.tokens, [token]: id };
          if (this.room.active) {
            const response = await this.gameRequest("/hub-roster", {
              players,
              tokens,
              host: this.room.host,
            });
            ensure(
              response.ok,
              "თამაში უკვე დაიწყო. შემოსვლას საერთო ოთახში დაბრუნების შემდეგ შეძლებ.",
            );
          }
          this.room.players = players;
          this.tokens = tokens;
          this.room.version++;
          await this.save();
          this.broadcast();
          return json({ id, token, code: this.room.code });
        }
        const id = this.tokens[u.searchParams.get("token") || ""];
        if (!id || !this.room.players.some((p) => p.id === id))
          return json({ error: "ხელახლა შემოდი ოთახში" }, 401);
        const play = u.pathname.match(/^\/play\/(axlos|draw|city|hangman|mission)$/);
        if (play) {
          const active = this.room.active;
          ensure(
            active &&
              active.game === play[1] &&
              active.run === u.searchParams.get("run"),
            "თამაში შეიცვალა. დაბრუნდი საერთო ოთახში.",
          );
          ensure(
            req.headers.get("Upgrade")?.toLowerCase() === "websocket",
            "მოთხოვნა დაუშვებელია",
          );
          u.pathname = "/socket";
          return this.gameStub().fetch(new Request(u, req));
        }
        if (
          u.pathname === "/socket" &&
          req.headers.get("Upgrade")?.toLowerCase() === "websocket"
        ) {
          for (const old of this.sockets())
            if (old.deserializeAttachment()?.id === id) {
              old.serializeAttachment({ id, retired: true });
              old.close(4001, "replaced");
            }
          const pair = new WebSocketPair();
          this.ctx.acceptWebSocket(pair[1]);
          pair[1].serializeAttachment({ id });
          await this.check();
          this.broadcast();
          await this.schedule();
          return new Response(null, { status: 101, webSocket: pair[0] });
        }
        return json({ error: "ვერ მოიძებნა" }, 404);
      } catch (e) {
        return json(
          { error: e instanceof Error ? e.message : "მოთხოვნა ვერ შესრულდა" },
          400,
        );
      }
    });
  }
  async removePlayer(id: string, leave = false) {
    const room = this.room!;
    // Keep the score/turn roster intact during an active game; revoke access.
    if (!room.active) room.players = room.players.filter((p) => p.id !== id);
    for (const [token, pid] of Object.entries(this.tokens))
      if (pid === id) delete this.tokens[token];
    if (room.active) await this.gameRequest("/hub-retire", { player: id });
    for (const ws of this.sockets())
      if (ws.deserializeAttachment().id === id) {
        this.send(ws, { type: leave ? "left" : "removed" });
        ws.serializeAttachment({ id, retired: true });
        ws.close(4003, "left");
      }
    if (room.host === id) room.hostMissingAt = Date.now() - 15000;
    await this.check();
  }
  async webSocketMessage(ws: WebSocket, value: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (ws.deserializeAttachment()?.retired) return;
        ensure(
          typeof value === "string" && value.length <= 4096,
          "მოთხოვნა ძალიან დიდია",
        );
        const id = ws.deserializeAttachment().id,
          bucket = this.rates.get(id),
          now = Date.now();
        if (!bucket || now - bucket.at >= 1000)
          this.rates.set(id, { at: now, count: 1 });
        else {
          bucket.count++;
          ensure(bucket.count <= 10, "ცოტა მოიცადე");
        }
        await this.check();
        const room = this.room;
        if (!room) return;
        ensure(
          this.tokens && Object.values(this.tokens).includes(id),
          "ხელახლა შემოდი ოთახში",
        );
        const b = JSON.parse(value as string);
        if (b.type === "sync") {
          this.broadcast();
          return;
        }
        if (b.type === "leave") {
          await this.removePlayer(id, true);
        } else {
          ensure(id === room.host, "ამ მოქმედებას მხოლოდ მასპინძელი ასრულებს");
          if (b.type === "choose") {
            ensure(!room.active, "ჯერ დაბრუნდით საერთო ოთახში");
            const game = gameId(b.game),
              info = games.find((g) => g.id === game)!;
            ensure(
              room.players.length >= info.minimum,
              `საჭიროა მინიმუმ ${info.minimum} მოთამაშე`,
            );
            ensure(
              room.players.every((p) => this.online().has(p.id)),
              "დაელოდე ყველას შეერთებას ან წაშალე გასული მოთამაშე",
            );
            if (game === "axlos")
              ensure(
                this.env.ANTHROPIC_API_KEY?.trim(),
                "AI-ის გასაღები ჯერ არ არის დამატებული",
              );
            const players = room.players.map((p) => ({
              id: p.id,
              name: p.name,
              ready: p.id === id,
            }));
            let initial: any;
            if (game === "axlos")
              initial = semanticGame(
                room.code,
                id,
                players.find((p) => p.id === id)!.name,
              );
            if (game === "draw")
              initial = drawingGame(
                room.code,
                id,
                players.find((p) => p.id === id)!.name,
                undefined,
              );
            if (game === "mission")
              initial = missionGame(
                room.code,
                id,
                players.find((p) => p.id === id)!.name,
              );
            if (game === "hangman")
              initial = hangmanGame(
                room.code,
                id,
                players.find((p) => p.id === id)!.name,
              );
            if (game === "city") {
              const categories = b.categories || [
                "ქალაქი",
                "სოფელი",
                "სახელი",
                "ცხოველი",
                "მცენარე",
              ];
              ensure(
                Array.isArray(categories) &&
                  categories.length >= 1 &&
                  categories.length <= 12 &&
                  categories.every(
                    (c) =>
                      typeof c === "string" &&
                      !!c.trim() &&
                      c.trim().length <= 80,
                  ),
                "შეავსე 1–12 კატეგორია",
              );
              const seconds = b.timerSeconds ?? 0;
              ensure([0, 30, 60, 90].includes(seconds), "აირჩიე ტაიმერი");
              initial = {
                code: room.code,
                host: id,
                categories: categories.map((c: string) => c.trim()),
                timerSeconds: seconds,
                phase: "lobby",
                rounds: [],
                used: [],
                expiresAt: room.expiresAt,
              };
            }
            initial.players = players;
            initial.managed = true;
            const active = {
              game,
              run: crypto.randomUUID(),
              startedAt: Date.now(),
            };
            const response = await this.gameStub(active).fetch(
              new Request("https://internal/hub-init", {
                method: "POST",
                body: JSON.stringify({ game: initial, tokens: this.tokens }),
              }),
            );
            ensure(response.ok, "თამაში ვერ გაიხსნა. სცადე ხელახლა.");
            room.active = active;
          } else if (b.type === "return") {
            ensure(
              room.active && b.run === room.active.run,
              "თამაში უკვე შეიცვალა",
            );
            const response = await this.gameRequest("/hub-close", {});
            ensure(response.ok, "თამაში ვერ დასრულდა");
            room.played.push({ game: room.active!.game, endedAt: Date.now() });
            room.played = room.played.slice(-30);
            delete room.active;
            room.players = room.players.filter((p) =>
              Object.values(this.tokens).includes(p.id),
            );
          } else if (b.type === "remove") {
            ensure(
              !room.active &&
                b.player !== id &&
                room.players.some((p) => p.id === b.player),
              "მოთამაშეს საერთო ოთახში დაბრუნების შემდეგ წაშლი",
            );
            await this.removePlayer(b.player);
          } else throw Error("უცნობი მოქმედება");
        }
        room.version++;
        await this.save();
        this.broadcast();
      } catch (e) {
        this.send(ws, {
          type: "error",
          error: e instanceof Error ? e.message : "მოქმედება ვერ შესრულდა",
        });
      }
    });
  }
  async webSocketClose(ws: WebSocket) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        ws.close();
      } catch {}
      if (ws.deserializeAttachment()?.retired) return;
      await this.check();
      this.broadcast();
      await this.schedule();
    });
  }
  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      await this.check();
      await this.schedule();
    });
  }
}

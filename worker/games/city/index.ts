import { managedRequest } from "../../managed";
import { DurableObject } from "cloudflare:workers";
import {
  alphabet,
  complete,
  reviewed,
  reactionEmojis,
  timerOptions,
  closeRound,
  roundExpired,
  type Game,
} from "../../../src/games/city/game";
interface Env {
  ROOMS: DurableObjectNamespace<CityRoom>;
  ASSETS: Fetcher;
}
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string) => {
  throw new Error(message);
};
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    if (!u.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.headers.get("Origin") && req.headers.get("Origin") !== u.origin)
      return json({ error: "მოთხოვნა დაუშვებელია" }, 403);
    try {
      if (u.pathname === "/api/create" && req.method === "POST") {
        const body = await req.text();
        if (body.length > 20000)
          return json({ error: "ძალიან დიდი მოთხოვნა" }, 413);
        for (let i = 0; i < 30; i++) {
          const a = new Uint32Array(1);
          crypto.getRandomValues(a);
          const code = String(1000 + (a[0] % 9000));
          const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
          const res = await stub.fetch(
            new Request(u.origin + "/init?code=" + code, {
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
      const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
      u.pathname = m[2] || "/info";
      return stub.fetch(new Request(u, req));
    } catch {
      return json({ error: "კავშირი ვერ დამყარდა. სცადე ხელახლა." }, 500);
    }
  },
};
export class CityRoom extends DurableObject<Env> {
  game: Game | undefined;
  tokens: Record<string, string> = {};
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.game = await ctx.storage.get("game");
      this.tokens = (await ctx.storage.get("tokens")) || {};
    });
  }
  async save() {
    if (!this.game) return;
    this.game.expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    await this.ctx.storage.put({ game: this.game, tokens: this.tokens });
    await this.scheduleAlarm();
  }
  async scheduleAlarm() {
    if (!this.game) return;
    const deadline =
      this.game.phase === "playing"
        ? this.game.rounds.at(-1)?.deadline
        : undefined;
    await this.ctx.storage.setAlarm(
      deadline ?? this.game.expiresAt ?? Date.now() + 24 * 60 * 60 * 1000,
    );
  }
  async checkDeadline() {
    if (this.game && roundExpired(this.game)) {
      closeRound(this.game, "timer");
      await this.save();
      this.broadcast();
    }
  }
  view(id: string) {
    const g = structuredClone(this.game!);
    g.players = g.players.map((p) => ({
      ...p,
      online: this.ctx
        .getWebSockets()
        .some((ws) => ws.readyState === 1 && !ws.deserializeAttachment()?.retired && ws.deserializeAttachment()?.id === p.id),
    }));
    if (g.phase === "playing" || g.phase === "ready") {
      const r = g.rounds.at(-1);
      if (r) {
        r.answers = { [id]: r.answers[id] || [] };
        r.scores = {};
      }
    }
    return g;
  }
  broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(
          JSON.stringify({
            type: "state",
            serverNow: Date.now(),
            game: this.view(ws.deserializeAttachment().id),
          }),
        );
      } catch {}
    }
  }
  async fetch(req: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const u = new URL(req.url);
      const managed = await managedRequest(req, this, this.ctx);
      if (managed) return managed;
      try {
        if (u.pathname === "/init") {
          if (this.game) return json({}, 409);
          const b = (await req.json()) as {
            name: string;
            categories: string[];
            timerSeconds?: number;
          };
          if (
            !b.name?.trim() ||
            b.name.length > 40 ||
            !Array.isArray(b.categories) ||
            !b.categories.length ||
            b.categories.some(
              (c) => typeof c !== "string" || !c.trim() || c.length > 80,
            )
          )
            return json({ error: "შეავსე სახელი და ყველა კატეგორია" }, 400);
          if (!timerOptions.includes((b.timerSeconds ?? 0) as 0 | 30 | 60 | 90))
            return json(
              { error: "აირჩიე ტაიმერი: 30, 60, 90 წამი ან გამორთული" },
              400,
            );
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.tokens[token] = id;
          this.game = {
            code: "",
            host: id,
            categories: b.categories.map((c) => c.trim()),
            players: [{ id, name: b.name.trim() }],
            phase: "lobby",
            rounds: [],
            used: [],
            timerSeconds: b.timerSeconds ?? 0,
          };
          this.game.code = u.searchParams.get("code") || "";
          await this.save();
          return json({ token, id, code: this.game.code });
        }
        if (!this.game)
          return json({ error: "ოთახი აღარ არსებობს ან კოდი არასწორია" }, 404);
        await this.checkDeadline();
        if (u.pathname === "/info")
          return json({
            categories: this.game.categories,
            phase: this.game.phase,
          });
        if (u.pathname === "/join" && req.method === "POST") {
          if (this.game.phase !== "lobby")
            return json({ error: "თამაში უკვე დაიწყო" }, 409);
          const b = (await req.json()) as { name: string };
          if (!b.name?.trim() || b.name.length > 40)
            return json({ error: "ჩაწერე სახელი (მაქს. 40 სიმბოლო)" }, 400);
          if (this.game.players.length >= 30)
            return json({ error: "ოთახი სავსეა" }, 409);
          const id = crypto.randomUUID(),
            token = crypto.randomUUID();
          this.tokens[token] = id;
          this.game.players.push({ id, name: b.name.trim() });
          await this.save();
          this.broadcast();
          return json({ id, token });
        }
        if (
          u.pathname === "/socket" &&
          req.headers.get("Upgrade") === "websocket"
        ) {
          const id = this.tokens[u.searchParams.get("token") || ""];
          if (!id) return json({ error: "ხელახლა შემოდი თამაშში" }, 401);
          for (const old of this.ctx.getWebSockets()) if (old.deserializeAttachment()?.id === id && !old.deserializeAttachment()?.retired) {
            old.serializeAttachment({ id, retired: true }); old.close(4001, "replaced");
          }
          const pair = new WebSocketPair();
          this.ctx.acceptWebSocket(pair[1]);
          pair[1].serializeAttachment({ id });
          this.broadcast();
          return new Response(null, { status: 101, webSocket: pair[0] });
        }
        return json({ error: "ვერ მოიძებნა" }, 404);
      } catch {
        return json({ error: "მოთხოვნა არასწორია" }, 400);
      }
    });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    await this.ctx.blockConcurrencyWhile(async () => {
      try {
        if (typeof data !== "string" || data.length > 50000) return;
        const b = JSON.parse(data),
          g = this.game;
        if (!g) return;
        await this.checkDeadline();
        const id = ws.deserializeAttachment().id,
          host = id === g.host;
        if (!g.players.some(p => p.id === id) || ws.deserializeAttachment()?.retired) return;
        let r = g.rounds.at(-1);
        if (b.type === "start") {
          if (!host || g.phase !== "lobby")
            fail("მხოლოდ შემქმნელს შეუძლია დაწყება");
          g.phase = "ready";
        } else if (b.type === "letter") {
          if (g.phase !== "ready") fail("რაუნდი უკვე დაწყებულია");
          const remaining = alphabet.filter((l) => !g.used.includes(l));
          if (!remaining.length) fail("ყველა ასო უკვე გამოიყენეთ");
          const a = new Uint32Array(1);
          crypto.getRandomValues(a);
          const letter = remaining[a[0] % remaining.length];
          g.used.push(letter);
          r = {
            letter,
            answers: {},
            scores: {},
            reactions: {},
            ...(g.timerSeconds
              ? { deadline: Date.now() + g.timerSeconds * 1000 }
              : {}),
          };
          for (const p of g.players) {
            r.answers[p.id] = g.categories.map(() => "");
            r.scores[p.id] = g.categories.map(() => null);
          }
          g.rounds.push(r);
          g.phase = "playing";
        } else if (b.type === "answers") {
          if (g.phase !== "playing" || !r) return;
          if (b.round !== g.rounds.length) return;
          if (
            !Array.isArray(b.answers) ||
            b.answers.length !== g.categories.length ||
            b.answers.some(
              (s: unknown) => typeof s !== "string" || s.length > 160,
            )
          )
            fail("პასუხი ძალიან გრძელია");
          r.answers[id] = b.answers;
        } else if (b.type === "stop") {
          if (g.phase !== "playing" || !r) return;
          if (b.round !== g.rounds.length) return;
          if (!b.force && !complete(r, id, g.categories.length))
            fail("ყველა ველი შეავსე ან სტოპს დიდხანს დააჭირე");
          closeRound(g, "player", id);
        } else if (b.type === "score") {
          if (g.phase !== "review" || !r) fail("ქულები ახლა არ იწერება");
          if (
            ![0, 5, 10, 15].includes(b.value) ||
            !Number.isInteger(b.index) ||
            b.index < 0 ||
            b.index >= g.categories.length
          )
            fail("არასწორი ქულა");
          r!.scores[id][b.index] = r!.answers[id][b.index].trim() ? b.value : 0;
        } else if (b.type === "reaction") {
          if (g.phase !== "review") fail("რეაქციები რაუნდის შემდეგაა");
          if (
            !Number.isInteger(b.round) ||
            b.round < 1 ||
            b.round > g.rounds.length ||
            !Number.isInteger(b.index) ||
            b.index < 0 ||
            b.index >= g.categories.length ||
            !g.players.some((p) => p.id === b.player) ||
            !reactionEmojis.includes(b.emoji)
          )
            fail("არასწორი რეაქცია");
          const target = g.rounds[b.round - 1];
          if (!target.answers[b.player]?.[b.index]?.trim())
            fail("ცარიელ პასუხს რეაქცია არ სჭირდება");
          target.reactions ??= {};
          const key = `${b.player}:${b.index}`;
          const votes = (target.reactions[key] ??= {});
          if (votes[id] === b.emoji) delete votes[id];
          else votes[id] = b.emoji;
        } else if (b.type === "next") {
          if (!host || g.phase !== "review" || !reviewed(g))
            fail("დაელოდე ყველა მოთამაშის შეფასებას");
          if (g.used.length === alphabet.length)
            fail("ასოები ამოიწურა — დაასრულე თამაში");
          g.phase = "ready";
        } else if (b.type === "finish") {
          if (!host || g.phase !== "review" || !reviewed(g))
            fail("ჯერ ყველა ქულა შეავსეთ");
          g.phase = "finished";
          await this.save();
          for (const socket of this.ctx.getWebSockets()) socket.send(JSON.stringify({ type: "finished", game: this.view(socket.deserializeAttachment().id), serverNow: Date.now() }));
          return;
        } else return;
        await this.save();
        this.broadcast();
      } catch (e) {
        ws.send(
          JSON.stringify({
            type: "error",
            error: e instanceof Error ? e.message : "შეცდომა",
          }),
        );
      }
    });
  }
  async webSocketClose(ws: WebSocket) {
    ws.close();
    this.broadcast();
  }
  async webSocketError(ws: WebSocket) {
    ws.close();
    this.broadcast();
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (!this.game) return;
      if (roundExpired(this.game)) {
        await this.checkDeadline();
        return;
      }
      if (this.game.expiresAt && Date.now() < this.game.expiresAt) {
        await this.scheduleAlarm();
        return;
      }
      for (const ws of this.ctx.getWebSockets()) {
        ws.send(JSON.stringify({ type: "expired" }));
        ws.close(1000, "expired");
      }
      await this.ctx.storage.deleteAll();
      this.game = undefined;
      this.tokens = {};
    });
  }
}

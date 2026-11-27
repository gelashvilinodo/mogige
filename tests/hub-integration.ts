import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const base = process.env.TEST_URL || "http://127.0.0.1:8793";
const all: Client[] = [];
type Session = { id: string; token: string; code: string };
async function post(path: string, data: unknown) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return { status: res.status, data: (await res.json()) as any };
}
class Client {
  ws: WebSocket;
  state: any;
  messages: any[] = [];
  constructor(
    public session: Session,
    public active?: { game: string; run: string },
  ) {
    const path = active
      ? `/api/play/${active.game}/rooms/${session.code}/socket?run=${active.run}&token=${session.token}`
      : `/api/hub/rooms/${session.code}/socket?token=${session.token}`;
    this.ws = new WebSocket(base.replace(/^http/, "ws") + path);
    this.ws.onmessage = (e) => {
      if (e.data === "pong") return;
      const m = JSON.parse(String(e.data));
      this.messages.push(m);
      if (m.room || m.game) this.state = m.room || m.game;
    };
    this.ws.onerror = () => {};
    all.push(this);
  }
  async until(predicate: () => boolean, timeout = 20000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (predicate()) return;
      await delay(20);
    }
    throw Error(
      "Timeout: " + JSON.stringify(this.messages.slice(-3)).slice(0, 1600),
    );
  }
  async ready() {
    await this.until(() => !!this.state);
  }
  send(type: string, rest: Record<string, unknown> = {}) {
    const last = this.state?.rounds?.at(-1);
    this.ws.send(
      JSON.stringify({
        type,
        ...(last
          ? {
              round:
                this.active?.game === "city"
                  ? this.state.rounds.length
                  : last.id,
              wordChanges: last.wordChanges || 0,
            }
          : {}),
        ...rest,
      }),
    );
  }
  async error(type: string, rest: Record<string, unknown> = {}) {
    this.messages = [];
    this.send(type, rest);
    await this.until(() => this.messages.some((m) => m.type === "error"));
  }
}
try {
  const bad = await fetch(base + "/api/hub/create", {
    method: "POST",
    headers: { Origin: "https://other.invalid" },
    body: JSON.stringify({ name: "უარი" }),
  });
  assert.equal(bad.status, 403);
  assert.equal((await post("/api/hub/create", { name: "" })).status, 400);
  const created = await post("/api/hub/create", { name: "QA მასპინძელი" });
  assert.equal(created.status, 200);
  const code = created.data.code;
  const sessions: Session[] = [created.data];
  for (const name of ["ანა", "გიო"])
    sessions.push((await post(`/api/hub/rooms/${code}/join`, { name })).data);
  const hubs = sessions.map((s) => new Client(s));
  await Promise.all(hubs.map((c) => c.ready()));
  const host = hubs[0],
    originalHost = sessions[0].id;
  assert.equal(JSON.stringify(host.state).includes(sessions[0].token), false);
  await hubs[1].error("choose", { game: "city" });
  host.send("choose", { game: "axlos" });
  await host.until(() => host.state.active?.game === "axlos");
  let active = host.state.active;
  let clients = sessions.map((s) => new Client(s, active));
  await Promise.all(clients.map((c) => c.ready()));
  // Joining while configuring a game updates its native lobby and shared roster.
  const fourth = await post(`/api/hub/rooms/${code}/join`, { name: "მარი" });
  assert.equal(fourth.status, 200);
  sessions.push(fourth.data);
  hubs.push(new Client(fourth.data));
  clients.push(new Client(fourth.data, active));
  await Promise.all([...hubs, ...clients].map((c) => c.ready()));
  await clients[0].until(() => clients[0].state.players.length === 4);
  const ids = sessions.map((s) => s.id);
  for (const c of clients.slice(1)) c.send("ready", { ready: true });
  await clients[0].until(() =>
    clients[0].state.players.every((p: any) => p.ready && p.online),
  );
  clients[0].send("start");
  await clients[0].until(() => clients[0].state.phase === "choosing");
  clients[0].send("set-word", { word: "ფარშევანგი" });
  await Promise.all(
    clients.map((c) => c.until(() => c.state.phase === "playing")),
  );
  assert.equal(clients[1].state.rounds[0].word, undefined);
  assert.equal(
    (await post(`/api/hub/rooms/${code}/join`, { name: "გვიანი" })).status,
    400,
  );
  clients[1].send("guess", { word: "მრავალფეროვანი", id: crypto.randomUUID() });
  await clients[1].until(() =>
    clients[1].state.rounds[0].guesses.some((g: any) => g.status === "scored"),
  );
  assert.ok(clients[1].state.rounds[0].guesses[0].score >= 65);
  assert.equal(clients[2].state.rounds[0].guesses.length, 0);
  clients[2].send("guess", { word: "ფარშევანგი", id: crypto.randomUUID() });
  await clients[0].until(() => clients[0].state.phase === "review");
  assert.equal(clients[0].state.rounds[0].winner, sessions[2].id);
  clients[0].send("finish");
  await clients[0].until(() => clients[0].state.phase === "finished");
  await hubs[1].error("return", { run: active.run });
  host.send("return", { run: active.run });
  await host.until(() => !host.state.active && host.state.played.length === 1);
  for (const c of clients) c.ws.close();
  assert.deepEqual(
    host.state.players.map((p: any) => p.id),
    ids,
  );
  console.log(
    "PASS semantic game, adjective AI, privacy, lobby join, exact winner, same room and IDs",
  );
  host.send("choose", { game: "draw" });
  await host.until(() => host.state.active?.game === "draw");
  active = host.state.active;
  clients = sessions.map((s) => new Client(s, active));
  await Promise.all(clients.map((c) => c.ready()));
  await host.error("return", { run: "stale-run" });
  clients[0].send("settings", {
    settings: { ...clients[0].state.settings, mode: "teams", seconds: 60 },
  });
  await clients[0].until(() => clients[0].state.settings.mode === "teams");
  clients[0].send("balance");
  await clients[0].until(() =>
    clients[0].state.players.every((p: any) => p.team),
  );
  await Promise.all(
    clients.map((c) =>
      c.until(() => c.state.players.every((p: any) => p.team)),
    ),
  );
  for (const c of clients.slice(1)) c.send("ready", { ready: true });
  await clients[0].until(() =>
    clients[0].state.players.every((p: any) => p.ready && p.online),
  );
  clients[0].send("start");
  await Promise.all(
    clients.map((c) => c.until(() => c.state.phase === "ready")),
  );
  const round = clients[0].state.rounds[0],
    drawerIndex = ids.indexOf(round.drawer),
    drawer = clients[drawerIndex];
  const teammateIndex = clients[0].state.players.findIndex(
    (p: any) => p.team === round.team && p.id !== round.drawer,
  );
  const opponentIndex = clients[0].state.players.findIndex(
    (p: any) => p.team !== round.team,
  );
  assert.equal(clients[teammateIndex].state.rounds[0].word, undefined);
  assert.ok(clients[opponentIndex].state.rounds[0].word);
  drawer.send("begin");
  await drawer.until(() => drawer.state.phase === "playing");
  drawer.send("ink", {
    revision: 0,
    stroke: "qa-stroke",
    seq: 0,
    points: [
      [0.2, 0.3],
      [0.4, 0.5],
    ],
    end: true,
  });
  await clients[teammateIndex].until(() =>
    clients[teammateIndex].messages.some((m) => m.type === "ink"),
  );
  drawer.send("change-word");
  await drawer.until(() => drawer.state.rounds[0].wordChanges === 1);
  drawer.send("winner", { player: sessions[teammateIndex].id });
  await clients[0].until(() => clients[0].state.phase === "review");
  clients[0].send("finish");
  await clients[0].until(() => clients[0].state.phase === "finished");
  host.send("return", { run: active.run });
  await host.until(() => !host.state.active && host.state.played.length === 2);
  for (const c of clients) c.ws.close();
  assert.deepEqual(
    host.state.players.map((p: any) => p.id),
    ids,
  );
  console.log(
    "PASS drawing teams, secret visibility, realtime ink, new-word penalty, manual winner and room carryover",
  );
  host.send("choose", {
    game: "city",
    categories: ["ქალაქი", "სახელი"],
    timerSeconds: 0,
  });
  await host.until(() => host.state.active?.game === "city");
  active = host.state.active;
  clients = sessions.map((s) => new Client(s, active));
  await Promise.all(clients.map((c) => c.ready()));
  assert.deepEqual(
    clients[0].state.players.map((p: any) => p.id),
    ids,
  );
  clients[0].send("start");
  await clients[0].until(() => clients[0].state.phase === "ready");
  clients[0].send("letter");
  await Promise.all(
    clients.map((c) => c.until(() => c.state.phase === "playing")),
  );
  for (const c of clients) c.send("answers", { answers: ["ქალაქი", "სახელი"] });
  await Promise.all(
    clients.map((c) =>
      c.until(() => c.state.rounds[0].answers[c.session.id]?.[0] === "ქალაქი"),
    ),
  );
  assert.equal(Object.keys(clients[1].state.rounds[0].answers).length, 1);
  clients[0].send("stop", { force: true });
  await Promise.all(
    clients.map((c) => c.until(() => c.state.phase === "review")),
  );
  for (const c of clients) {
    c.send("score", { index: 0, value: 10 });
    c.send("score", { index: 1, value: 10 });
  }
  await clients[0].until(() =>
    Object.values(clients[0].state.rounds[0].scores).every((scores: any) =>
      scores.every((n: any) => n !== null),
    ),
  );
  clients[0].send("finish");
  await Promise.all(
    clients.map((c) => c.until(() => c.state.phase === "finished")),
  );
  const restored = new Client(sessions[1], active);
  await restored.ready();
  assert.equal(restored.state.phase, "finished");
  host.send("return", { run: active.run });
  await host.until(() => !host.state.active && host.state.played.length === 3);
  assert.deepEqual(
    host.state.players.map((p: any) => p.id),
    ids,
  );
  console.log(
    "PASS city private answers, manual scoring, persistent final results and three-game same-room cycle",
  );
  // Shared host transfers after the grace period; an offline member can be removed.
  host.ws.close();
  await hubs[1].until(() => hubs[1].state.host === sessions[1].id, 22000);
  assert.notEqual(hubs[1].state.host, originalHost);
  hubs[1].send("remove", { player: sessions[3].id });
  await hubs[1].until(() => hubs[1].state.players.length === 3);
  await hubs[3].until(() => hubs[3].messages.some((m) => m.type === "removed"));
  const direct = await fetch(base + `/api/play/city/rooms/${code}/hub-init`, {
    method: "POST",
    body: "{}",
  });
  assert.equal(direct.status, 404);
  console.log(
    "PASS shared host transfer, removal and inaccessible internal game bootstrap routes",
  );
  console.log("ALL HUB INTEGRATION CHECKS PASSED");
} finally {
  for (const c of all) c.ws.close();
}

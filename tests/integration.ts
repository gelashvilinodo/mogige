import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const base = process.env.TEST_URL || "http://127.0.0.1:8793";
async function post(path: string, body: unknown) {
  const r = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json()) as any };
}
const clients: Client[] = [];
class Client {
  ws: WebSocket;
  messages: any[] = [];
  game: any;
  constructor(public session: { code: string; id: string; token: string }) {
    this.ws = new WebSocket(
      `${base.replace("http", "ws")}/api/rooms/${session.code}/socket?token=${session.token}`,
    );
    this.ws.onmessage = (e) => {
      if (e.data === "pong") return;
      const m = JSON.parse(String(e.data));
      if (m.game) this.game = m.game;
      this.messages.push(m);
    };
    clients.push(this);
  }
  async wait(predicate: (m: any) => boolean, timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const index = this.messages.findIndex(predicate);
      if (index >= 0) return this.messages.splice(index, 1)[0];
      await delay(15);
    }
    throw Error(
      "Timeout: " +
        this.messages
          .map((m) => m.type + ":" + (m.error || m.game?.phase || ""))
          .join(","),
    );
  }
  async state(predicate: (g: any) => boolean, timeout = 15000) {
    return (
      await this.wait((m) => m.type === "state" && predicate(m.game), timeout)
    ).game;
  }
  send(type: string, body: Record<string, unknown> = {}) {
    this.ws.send(
      JSON.stringify({
        type,
        ...(this.game?.rounds.at(-1)
          ? { round: this.game.rounds.at(-1).id }
          : {}),
        ...body,
      }),
    );
  }
  guess(word: string) {
    const id = crypto.randomUUID();
    this.send("guess", { id, word });
    return id;
  }
}
try {
  const status = (await fetch(base + "/api/status").then((r) => r.json())) as {
    aiConfigured: boolean;
  };
  assert.equal(
    status.aiConfigured,
    true,
    "Configure ANTHROPIC_API_KEY before live integration tests",
  );
  const created = await post("/api/create", { name: "ანა" });
  assert.equal(created.status, 200);
  const code = created.body.code,
    second = await post(`/api/rooms/${code}/join`, { name: "ბექა" }),
    third = await post(`/api/rooms/${code}/join`, { name: "გიო" });
  const a = new Client(created.body),
    b = new Client(second.body),
    c = new Client(third.body);
  await Promise.all([a, b, c].map((x) => x.wait((m) => m.type === "state")));
  b.send("start");
  await b.wait((m) => m.type === "error");
  a.send("start");
  await a.wait((m) => m.type === "error");
  b.send("ready", { ready: true });
  c.send("ready", { ready: true });
  await a.state((g) => g.players.every((p: any) => p.ready));
  a.send("start");
  await Promise.all(
    [a, b, c].map((x) => x.state((g) => g.phase === "choosing")),
  );
  a.send("set-word", { word: "ტელეფონი" });
  await Promise.all(
    [a, b, c].map((x) => x.state((g) => g.phase === "playing")),
  );
  assert.equal(a.game.rounds[0].word, "ტელეფონი");
  assert.equal(b.game.rounds[0].word, undefined);
  assert.equal(b.game.rounds[0].checkId, undefined);
  assert.equal(
    (await post(`/api/rooms/${code}/join`, { name: "გვიანი" })).status,
    400,
  );
  a.guess("ძაღლი");
  await a.wait((m) => m.type === "error");
  const guess = b.guess("სმარტფონი");
  await b.state((g) =>
    g.rounds[0]?.guesses.some(
      (x: any) => x.id === guess && x.status === "scored",
    ),
  );
  assert.ok(
    b.game.rounds[0].guesses.find((x: any) => x.id === guess).score >= 65,
  );
  const duplicate = c.guess("სმარტფონი");
  await c.state((g) =>
    g.rounds[0]?.guesses.some(
      (x: any) => x.id === duplicate && x.status === "scored",
    ),
  );
  assert.equal(
    c.game.rounds[0].guesses.find((x: any) => x.id === duplicate).score,
    b.game.rounds[0].guesses.find((x: any) => x.id === guess).score,
  );
  assert.equal(
    c.game.rounds[0].guesses.some((x: any) => x.player === b.session.id),
    false,
  );
  const restored = new Client(b.session);
  await restored.state((g) => g.phase === "playing");
  assert.equal(restored.game.rounds[0].guesses[0].text, "სმარტფონი");
  assert.equal(restored.game.rounds[0].word, undefined);
  await delay(750);
  const pending = restored.guess("ძაღლი");
  await restored.state((g) =>
    g.rounds[0]?.guesses.some((x: any) => x.id === pending),
  );
  // This exact answer must not wait for the other player's in-flight API request.
  const started = Date.now();
  c.guess("ტელეფონი");
  await a.state((g) => g.phase === "review");
  assert.ok(Date.now() - started < 5000);
  assert.equal(a.game.rounds[0].winner, c.session.id);
  assert.equal(a.game.rounds[0].word, "ტელეფონი");
  a.send("next");
  await Promise.all(
    [a, c, restored].map((x) =>
      x.state((g) => g.phase === "choosing" && g.rounds.length === 2),
    ),
  );
  assert.equal(c.game.rounds[1].setter, c.session.id);
  // Unknown to the bundled starter pool: exercises paid word validation.
  c.send("set-word", { word: "მიკროპროცესორი" });
  await a.state((g) => g.phase === "playing" && g.rounds.length === 2);
  assert.equal(a.game.rounds[1].word, undefined);
  a.guess("მიკროპროცესორი");
  await c.state((g) => g.phase === "review" && g.rounds.length === 2);
  assert.equal(c.game.rounds[1].winner, a.session.id);
  a.send("finish");
  await restored.state((g) => g.phase === "finished");
  a.send("rematch");
  await restored.state((g) => g.phase === "lobby" && g.rounds.length === 0);
  console.log(
    "PASS: create/join/readiness, host authorization, real Haiku score and validation, same-pair consistency, secret/guess privacy, reconnect, exact answer while AI is pending, one winner, winner becomes setter, finish/rematch",
  );
  for (const client of clients) client.messages = [];
  a.ws.close();
  await c.wait((m) => m.game?.host !== a.session.id, 20000);
  assert.ok(c.game.players.find((p: any) => p.id === c.game.host)?.online);
  console.log("PASS: host transfer after 15 seconds");
} finally {
  for (const client of clients) client.ws.close();
}

// These routes are available only on DO stubs. The public router forwards only
// authenticated /socket requests, never an arbitrary path to a game object.
export async function managedRequest(
  req: Request,
  room: {
    game?: any;
    tokens: Record<string, string>;
    save: (...args: any[]) => Promise<void>;
    broadcast: () => void;
  },
  ctx: DurableObjectState,
): Promise<Response | undefined> {
  const path = new URL(req.url).pathname;
  if (!path.startsWith("/hub-")) return;
  if (path === "/hub-init" && req.method === "POST") {
    if (room.game)
      return Response.json({ error: "უკვე არსებობს" }, { status: 409 });
    const body = (await req.json()) as {
      game: unknown;
      tokens: Record<string, string>;
    };
    room.game = body.game;
    room.tokens = body.tokens;
    await room.save();
    return Response.json({ ok: true });
  }
  if (!room.game?.managed)
    return Response.json({ error: "ვერ მოიძებნა" }, { status: 404 });
  if (path === "/hub-info") return Response.json({ phase: room.game.phase });
  if (path === "/hub-roster" && req.method === "POST") {
    if (room.game.phase !== "lobby")
      return Response.json({ error: "თამაში უკვე დაიწყო" }, { status: 409 });
    const b = (await req.json()) as {
      players: { id: string; name: string }[];
      tokens: Record<string, string>;
      host: string;
    };
    room.game.players = b.players.map((p) => ({
      ready: false,
      ...room.game.players.find((old: { id: string }) => old.id === p.id),
      ...p,
    }));
    room.game.host = b.host;
    room.tokens = b.tokens;
    await room.save();
    room.broadcast();
    return Response.json({ ok: true });
  }
  if (path === "/hub-host" && req.method === "POST") {
    const { host } = (await req.json()) as { host: string };
    if (!room.game.players.some((p: { id: string }) => p.id === host))
      return Response.json({ error: "მოთამაშე ვერ მოიძებნა" }, { status: 400 });
    room.game.host = host;
    delete room.game.hostMissingAt;
    await room.save();
    room.broadcast();
    return Response.json({ ok: true });
  }
  if (path === "/hub-retire" && req.method === "POST") {
    const { player } = (await req.json()) as { player: string };
    for (const [token, id] of Object.entries(room.tokens))
      if (id === player) delete room.tokens[token];
    for (const ws of ctx.getWebSockets())
      if (ws.deserializeAttachment()?.id === player) {
        ws.serializeAttachment({ id: player, retired: true });
        ws.close(4003, "left");
      }
    await room.save();
    room.broadcast();
    return Response.json({ ok: true });
  }
  if (path === "/hub-close" && req.method === "POST") {
    room.game.phase = "finished";
    room.tokens = {};
    await room.save();
    for (const ws of ctx.getWebSockets()) {
      ws.serializeAttachment({ ...ws.deserializeAttachment(), retired: true });
      ws.close(4004, "game switched");
    }
    return Response.json({ ok: true });
  }
  return Response.json({ error: "ვერ მოიძებნა" }, { status: 404 });
}

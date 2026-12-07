import { useCallback, useEffect, useRef, useState } from "react";
import type { Game } from "./game";
export type Session = { code: string; id: string; token: string };
export function readSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem("mogige.session") || "null");
    const invited = new URLSearchParams(location.search).get("room");
    return s &&
      /^\d{4}$/.test(s.code) &&
      typeof s.id === "string" &&
      typeof s.token === "string" &&
      (!invited || invited === s.code)
      ? s
      : null;
  } catch {
    return null;
  }
}
export function useRoom(session: Session | null) {
  const [game, setGame] = useState<Game | null>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState("");
  const [offset, setOffset] = useState(0),
    [terminal, setTerminal] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const send = useCallback((data: Record<string, unknown>) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    socket.current.send(JSON.stringify(data));
    return true;
  }, []);
  useEffect(() => {
    setGame(null);
    setTerminal(false);
    setError("");
    setConnected(false);
    if (!session) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout>,
      heartbeat: ReturnType<typeof setInterval>,
      attempt = 0,
      lastMessage = Date.now();
    const connect = () => {
      if (!alive) return;
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/play/hangman/rooms/${session.code}/socket?run=${encodeURIComponent(new URLSearchParams(location.search).get("run") || "")}&token=${encodeURIComponent(session.token)}`,
      );
      socket.current = ws;
      ws.onopen = () => {
        if (!alive) {
          ws.close();
          return;
        }
        setError("");
        lastMessage = Date.now();
        attempt = 0;
        heartbeat = setInterval(() => {
          if (Date.now() - lastMessage > 45000) {
            ws.close();
            return;
          }
          if (ws.readyState === WebSocket.OPEN) ws.send("ping");
        }, 15000);
      };
      ws.onmessage = (e) => {
        lastMessage = Date.now();
        if (e.data === "pong") return;
        try {
          const m = JSON.parse(e.data);
          if (m.type === "error") {
            setError(m.error);
            return;
          }
          if (m.type === "removed" || m.type === "expired") {
            setError(
              m.type === "removed"
                ? "მასპინძელმა ოთახიდან გამოგიყვანა."
                : "ოთახის ვადა ამოიწურა. შექმენი ახალი თამაში.",
            );
            setTerminal(true);
            alive = false;
            ws.close();
            return;
          }
          if (m.type === "state") {
            setGame(m.game);
            setOffset(m.serverNow - Date.now());
            setConnected(true);
          }
        } catch {
          setError("მონაცემები ვერ განახლდა. კავშირი აღდგება.");
          ws.close();
        }
      };
      ws.onclose = (e) => {
        clearInterval(heartbeat);
        setConnected(false);
        if (e.code === 4001) {
          alive = false;
          setTerminal(true);
          setError(
            "ოთახი სხვა ჩანართში გაიხსნა. გასაგრძელებლად განაახლე ეს გვერდი.",
          );
        }
        if (alive) {
          attempt++;
          timer = setTimeout(
            connect,
            Math.min(1000 * 2 ** Math.min(attempt - 1, 4), 12000),
          );
          if (attempt >= 3)
            setError("კავშირი აღდგენის პროცესშია. გადაამოწმე ინტერნეტი.");
        }
      };
      ws.onerror = () => ws.close();
    };
    const sync = () => {
      if (document.visibilityState === "visible") {
        if (socket.current?.readyState === WebSocket.OPEN)
          send({ type: "sync" });
      }
    };
    connect();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearInterval(heartbeat);
      socket.current?.close();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [session, send]);
  return { game, connected, error, setError, send, offset, terminal };
}

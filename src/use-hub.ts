import { useCallback, useEffect, useRef, useState } from "react";
import type { HubState, Session } from "./hub-model";
export function storedSession(): Session | null {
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
export function useHub(session: Session | null) {
  const [room, setRoom] = useState<HubState | null>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState(""),
    [terminal, setTerminal] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const send = useCallback((data: Record<string, unknown>) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false;
    socket.current.send(JSON.stringify(data));
    return true;
  }, []);
  useEffect(() => {
    setRoom(null);
    setError("");
    setTerminal(false);
    setConnected(false);
    if (!session) return;
    let alive = true,
      reconnect: ReturnType<typeof setTimeout>,
      heartbeat: ReturnType<typeof setInterval>,
      attempts = 0,
      lastMessage = Date.now();
    const connect = () => {
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/hub/rooms/${session.code}/socket?token=${encodeURIComponent(session.token)}`,
      );
      socket.current = ws;
      ws.onopen = () => {
        if (!alive) {
          ws.close();
          return;
        }
        attempts = 0;
        lastMessage = Date.now();
        setError("");
        heartbeat = setInterval(() => {
          if (Date.now() - lastMessage > 45000) ws.close();
          else if (ws.readyState === WebSocket.OPEN) ws.send("ping");
        }, 15000);
      };
      ws.onmessage = (e) => {
        lastMessage = Date.now();
        if (e.data === "pong") return;
        try {
          const m = JSON.parse(e.data);
          if (m.type === "state") {
            setRoom(m.room);
            setConnected(true);
          }
          if (m.type === "error") setError(m.error);
          if (["removed", "expired", "left"].includes(m.type)) {
            setError(
              m.type === "removed"
                ? "მასპინძელმა ოთახიდან გამოგიყვანა."
                : m.type === "expired"
                  ? "ოთახის ვადა ამოიწურა. შექმენი ახალი ოთახი."
                  : "ოთახიდან გახვედი.",
            );
            setTerminal(true);
            alive = false;
            ws.close();
          }
        } catch {
          setError("კავშირი აღდგენის პროცესშია");
          ws.close();
        }
      };
      ws.onclose = (e) => {
        clearInterval(heartbeat);
        setConnected(false);
        if (e.code === 4001) {
          alive = false;
          setTerminal(true);
          setError("ოთახი სხვა ჩანართში გაიხსნა.");
        }
        if (alive) {
          attempts++;
          if (attempts >= 4)
            setError(
              "ოთახთან კავშირი ვერ აღდგა. გადაამოწმე ინტერნეტი ან ხელახლა შემოდი.",
            );
          reconnect = setTimeout(
            connect,
            Math.min(1000 * 2 ** Math.min(attempts - 1, 4), 12000),
          );
        }
      };
      ws.onerror = () => ws.close();
    };
    const sync = () => {
      if (document.visibilityState === "visible") send({ type: "sync" });
    };
    connect();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      alive = false;
      clearTimeout(reconnect);
      clearInterval(heartbeat);
      socket.current?.close();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [session, send]);
  return { room, connected, error, setError, terminal, send };
}

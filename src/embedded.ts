import { useEffect } from "react";
import "./embedded.css";
export function useEmbedded(
  setTheme: (value: string) => void,
  showRules: () => void,
  phase?: string,
) {
  useEffect(() => {
    if (window.parent === window) return;
    document.documentElement.classList.add("embedded-game");
    const message = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      if (
        e.data?.type === "mogige-theme" &&
        ["dark", "light"].includes(e.data.theme)
      )
        setTheme(e.data.theme);
      if (e.data?.type === "mogige-rules") showRules();
    };
    const storage = (e: StorageEvent) => {
      if (e.key === "mogige.theme" && e.newValue) setTheme(e.newValue);
    };
    window.addEventListener("message", message);
    window.addEventListener("storage", storage);
    window.parent.postMessage({ type: "mogige-loaded" }, location.origin);
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("storage", storage);
    };
  }, []);
  useEffect(() => {
    if (window.parent !== window)
      window.parent.postMessage(
        { type: "mogige-phase", phase },
        location.origin,
      );
  }, [phase]);
}
export function leaveSharedRoom() {
  if (window.parent !== window)
    window.parent.postMessage({ type: "mogige-leave" }, location.origin);
}

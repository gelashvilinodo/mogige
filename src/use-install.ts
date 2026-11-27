import { useEffect, useState } from "react";
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
export function useInstall() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if (window.parent !== window) return;
    const media = matchMedia("(display-mode: standalone)");
    const update = () =>
      setInstalled(
        media.matches ||
          !!(navigator as Navigator & { standalone?: boolean }).standalone,
      );
    const before = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
    };
    update();
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", complete);
    media.addEventListener("change", update);
    const register = () => {
      if ("serviceWorker" in navigator)
        void navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .catch(() => {});
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      window.removeEventListener("beforeinstallprompt", before);
      window.removeEventListener("appinstalled", complete);
      window.removeEventListener("load", register);
      media.removeEventListener("change", update);
    };
  }, []);
  async function install() {
    if (!prompt) return false;
    try {
      await prompt.prompt();
      await prompt.userChoice;
      return true;
    } catch {
      return false;
    } finally {
      setPrompt(null);
    }
  }
  return { installed, install };
}

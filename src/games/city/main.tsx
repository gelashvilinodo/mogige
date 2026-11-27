import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  Plus,
  QrCode,
  Copy,
  Check,
  Users,
  Wifi,
  WifiOff,
  X,
  Play,
  Trophy,
  LogOut,
  Download,
  Camera,
  Trash2,
  Shuffle,
  BookOpen,
  Timer,
  Share2,
} from "lucide-react";
import QRCode from "qrcode";
import type { IScannerControls } from "@zxing/browser";
import "@fontsource-variable/noto-sans-georgian";
import {
  alphabet,
  total,
  reviewed,
  winners,
  reactionEmojis,
  timerOptions,
  type Game,
  type Player,
  type Reaction,
} from "./game";
import { createResultCard } from "./result-card";
import "./style.css";
import { PartyCelebration } from "../../victory";
import { useEmbedded, leaveSharedRoom } from "../../embedded";
type Session = { code: string; id: string; token: string };
const stored = () => {
  try {
    return JSON.parse(
      sessionStorage.getItem("mogige.session") || "null",
    ) as Session | null;
  } catch {
    return null;
  }
};
function App() {
  const [theme, setTheme] = useState(localStorage.getItem("mogige.theme") || "dark");
  const [screen, setScreen] = useState("home");
  const [name, setName] = useState(localStorage.getItem("name") || "");
  const [categories, setCategories] = useState([
    "ქალაქი",
    "სოფელი",
    "სახელი",
    "ცხოველი",
    "მცენარე",
  ]);
  const [code, setCode] = useState(
    new URLSearchParams(location.search).get("room") || "",
  );
  const [session, setSession] = useState<Session | null>(stored);
  const [game, setGame] = useState<Game | null>(null);
  const [finished, setFinished] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [serverOffset, setServerOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [shareData, setShareData] = useState<{
    game: Game;
    round?: number;
  } | null>(null);
  const [cardUrl, setCardUrl] = useState("");
  const [cardFile, setCardFile] = useState<File | null>(null);
  const [cardError, setCardError] = useState("");
  const [tableSelection, setTableSelection] = useState<{
    key: string;
    player: string;
  } | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [rules, setRules] = useState(false);
  const [install, setInstall] = useState<any>(null);
  const [celebrate, setCelebrate] = useState(false);
  const socket = useRef<WebSocket | null>(null),
    inputs = useRef<(HTMLInputElement | null)[]>([]),
    hold = useRef<ReturnType<typeof setTimeout> | null>(null),
    held = useRef(false),
    video = useRef<HTMLVideoElement | null>(null),
    controls = useRef<IScannerControls | null>(null),
    roundSeen = useRef(0);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("mogige.theme", theme);
  }, [theme]);
  useEffect(() => {
    const f = (e: Event) => {
      e.preventDefault();
      setInstall(e);
    };
    window.addEventListener("beforeinstallprompt", f);
    if (window.parent === window && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js");
    return () => window.removeEventListener("beforeinstallprompt", f);
  }, []);
  useEffect(() => {
    if (code && !session) setScreen("join");
  }, []);
  useEffect(() => {
    if (!session) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const connect = () => {
      let hydrate = true;
      const ws = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/play/city/rooms/${session.code}/socket?run=${encodeURIComponent(new URLSearchParams(location.search).get("run") || "")}&token=${encodeURIComponent(session.token)}`,
      );
      socket.current = ws;
      ws.onopen = () => {
        failures = 0;
        setConnected(true);
        setError("");
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "error") {
          setError(msg.error);
          return;
        }
        if (msg.type === "expired") {
          setError("ოთახის ვადა ამოიწურა. შექმენი ახალი თამაში.");
          reset();
          return;
        }
        if (msg.game) {
          if (typeof msg.serverNow === "number")
            setServerOffset(msg.serverNow - Date.now());
          setGame(msg.game);
          setFinished(msg.game.phase === "finished");
          setScreen("game");
          const g: Game = msg.game;
          if (hydrate || g.rounds.length !== roundSeen.current) {
            roundSeen.current = g.rounds.length;
            setAnswers(
              g.rounds.at(-1)?.answers[session.id] ||
                g.categories.map(() => ""),
            );
          }
          if (g.phase === "ready") setAnswers(g.categories.map(() => ""));
          hydrate = false;
          if (msg.type === "finished") {
            setShareData({ game: g });
            setFinished(true);
            // The shared room stays connected; keep results on screen.
          }
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (alive) {
          failures++;
          if (failures >= 5) {
            setError(
              "ოთახთან კავშირი ვერ აღდგა. გადაამოწმე ინტერნეტი ან დაბრუნდი მთავარზე.",
            );
          }
          timer = setTimeout(
            connect,
            Math.min(1000 * 2 ** Math.min(failures, 4), 12000),
          );
        }
      };
      ws.onerror = () => ws.close();
    };
    connect();
    return () => {
      alive = false;
      clearTimeout(timer);
      socket.current?.close();
      setConnected(false);
    };
  }, [session]);
  useEffect(() => {
    if (!session) return;
    QRCode.toDataURL(`${location.origin}/?room=${session.code}`, {
      width: 260,
      margin: 2,
      color: { dark: "#121820", light: "#ffffff" },
    }).then(setQr);
  }, [session?.code]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen, game?.phase, finished]);
  useEmbedded(setTheme, () => setRules(true), game?.phase);
  const allReviewed = game ? reviewed(game) : false;
  useEffect(() => {
    if (game?.phase === "review" && allReviewed) {
      setCelebrate(true);
      const t = setTimeout(() => setCelebrate(false), 2000);
      return () => clearTimeout(t);
    }
  }, [game?.rounds.length, allReviewed]);
  useEffect(() => {
    if (!finished) return;
    setCelebrate(true);
    const t = setTimeout(() => {
      setCelebrate(false);
    }, 2000);
    return () => clearTimeout(t);
  }, [finished]);
  useEffect(() => {
    if (game?.phase !== "playing" || !game.rounds.at(-1)?.deadline) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(tick);
  }, [game?.phase, game?.rounds.length]);
  useEffect(() => {
    setCardFile(null);
    setCardUrl("");
    setCardError("");
    if (!shareData) return;
    let cancelled = false;
    let url = "";
    createResultCard(shareData.game, shareData.round)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setCardUrl(url);
        setCardFile(
          new File([blob], "qalaqobana-results.png", { type: "image/png" }),
        );
      })
      .catch(() => {
        if (!cancelled)
          setCardError("ბარათი ვერ მომზადდა. დახურე და სცადე ხელახლა.");
      });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShareData(null);
    };
    window.addEventListener("keydown", escape);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      window.removeEventListener("keydown", escape);
    };
  }, [shareData]);
  useEffect(() => {
    if (!scanner || !video.current) return;
    let cancelled = false;
    import("@zxing/browser")
      .then(({ BrowserQRCodeReader }) => {
        if (cancelled || !video.current) return;
        const reader = new BrowserQRCodeReader();
        return reader
          .decodeFromVideoDevice(undefined, video.current, (result) => {
            if (result) {
              try {
                const u = new URL(result.getText());
                const c = u.searchParams.get("room");
                if (!c || !/^\d{4}$/.test(c)) throw Error();
                setCode(c);
                setScreen("join");
                setScanner(false);
              } catch {
                setError("ეს ქალაქობანას QR კოდი არ არის");
              }
            }
          })
          .then((c) => {
            if (cancelled) c.stop();
            else controls.current = c;
          });
      })
      .catch(() => {
        setError(
          "კამერა ვერ გაიხსნა. დაუშვი კამერაზე წვდომა ან გამოიყენე ოთხნიშნა კოდი.",
        );
        setScanner(false);
      });
    return () => {
      cancelled = true;
      controls.current?.stop();
      controls.current = null;
    };
  }, [scanner]);
  function reset() {
    if (window.parent !== window) { leaveSharedRoom(); return; }
    setSession(null);
    setGame(null);
    setFinished(false);
    setScreen("home");
    setAnswers([]);
    roundSeen.current = 0;
    sessionStorage.removeItem("mogige.session");
    history.replaceState({}, "", "/");
    setCode("");
  }
  function send(data: object) {
    if (socket.current?.readyState !== WebSocket.OPEN) {
      setError("დაელოდე კავშირის აღდგენას");
      return false;
    }
    setError("");
    socket.current.send(JSON.stringify(data));
    return true;
  }
  async function enter(create: boolean) {
    if (!name.trim()) {
      setError("ჯერ შენი სახელი გვითხარი");
      return;
    }
    if (create && categories.some((c) => !c.trim())) {
      setError("ყველა კატეგორია შეავსე");
      return;
    }
    if (!create && !/^\d{4}$/.test(code)) {
      setError("ჩაწერე ოთხნიშნა კოდი");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        create ? "/api/create" : `/api/rooms/${code}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, categories, timerSeconds }),
        },
      );
      const b = (await res.json()) as {
        error?: string;
        id: string;
        token: string;
        code: string;
      };
      if (!res.ok) throw Error(b.error);
      const s = { id: b.id, token: b.token, code: create ? b.code : code };
      localStorage.setItem("name", name.trim());
      sessionStorage.setItem("mogige.session", JSON.stringify(s));
      setSession(s);
      history.replaceState({}, "", `/?room=${s.code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "კავშირი ვერ დამყარდა");
    } finally {
      setBusy(false);
    }
  }
  function changeAnswer(i: number, value: string) {
    const next = [...answers];
    next[i] = value;
    setAnswers(next);
    send({ type: "answers", answers: next, round: game!.rounds.length });
  }
  function stop(force = false) {
    if (!game || game.phase !== "playing") return;
    if (!force) {
      const missing = game.categories.findIndex((_, i) => !answers[i]?.trim());
      if (missing >= 0) {
        setError(`„${game.categories[missing]}“ ჯერ ცარიელია`);
        inputs.current[missing]?.focus();
        return;
      }
    }
    send({ type: "answers", answers, round: game.rounds.length });
    send({ type: "stop", force, round: game.rounds.length });
  }
  const me = session?.id || "",
    host = game?.host === me,
    current = game?.rounds.at(-1),
    roundIndex = (game?.rounds.length || 1) - 1;
  const remainingSeconds = current?.deadline
    ? Math.max(0, Math.ceil((current.deadline - now - serverOffset) / 1000))
    : null;
  const timeUp = game?.phase === "playing" && remainingSeconds === 0;
  function downloadCard() {
    if (!cardUrl) return;
    const link = document.createElement("a");
    link.href = cardUrl;
    link.download = "qalaqobana-results.png";
    link.click();
  }
  async function shareCard() {
    if (!cardFile) return;
    setCardError("");
    if (!navigator.canShare?.({ files: [cardFile] })) {
      downloadCard();
      return;
    }
    try {
      await navigator.share({
        files: [cardFile],
        title: "ქალაქობანა — შედეგები",
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setCardError("გაზიარება ვერ გაიხსნა — შეგიძლია ბარათი შეინახო.");
    }
  }
  const tableKey = `${session?.code}:${game?.rounds.length}`;
  const selectedPlayer =
    tableSelection?.key === tableKey &&
    game?.players.some((p) => p.id === tableSelection.player)
      ? tableSelection.player
      : me;
  const tablePlayers =
    game?.players.filter((p) => p.id === selectedPlayer) || [];
  const nameField = (
    <label className="field">
      შენი სახელი
      <input
        autoComplete="nickname"
        maxLength={40}
        placeholder="მაგალითად, ნოდო"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
    </label>
  );
  return (
    <div className="app">
      <PartyCelebration event={game ? `city:${game.rounds.length}:${game.phase}:${allReviewed}` : undefined} winners={game && (finished || (game.phase === "review" && allReviewed)) ? winners(game, finished ? undefined : game.rounds.length - 1).map(p => p.id) : []} player={session?.id}/>
      <header>
        <button
          className="brand"
          onClick={() => {
            if (!game) {
              setScreen("home");
              setError("");
            }
          }}
          aria-label="ქალაქობანა"
        >
          <span className="brand-icon">ქ</span>
          <span>
            ქალაქობანა<small>ერთი ასო, ათასი იდეა</small>
          </span>
        </button>
        <div className="header-actions">
          {game && (
            <span className={"connection " + (connected ? "ok" : "")}>
              {connected ? <Wifi size={16} /> : <WifiOff size={16} />}
              <span>{connected ? "კავშირზეა" : "ვუკავშირდებით"}</span>
            </span>
          )}
          <button
            className="icon"
            aria-label="რეჟიმის შეცვლა"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            className="icon"
            aria-label="წესები"
            onClick={() => setRules(true)}
          >
            <BookOpen size={20} />
          </button>
        </div>
      </header>
      <main>
        {error && (
          <div role="alert" className="error">
            {error}
            <button aria-label="დახურვა" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {!game && screen === "home" && (
          <>
            <section className="hero">
              <div className="eyebrow">
                <span /> ძველი თამაში, ახალი ამბები
              </div>
              <h1>
                ერთი ასო.
                <br />
                ათასი <em>იდეა.</em>
              </h1>
              <p>
                შეკრიბე შენი ხალხი. აირჩიეთ ასო.
                <br />
                დანარჩენს თქვენი ფანტაზია მიხედავს.
              </p>
              <div className="letter-scene" aria-hidden="true">
                <span className="tile tile-back">ბ</span>
                <span className="tile tile-main">
                  ქ<small>ქალაქი</small>
                </span>
                <span className="tile tile-right">ა</span>
                <span className="spark s1">✦</span>
                <span className="spark s2">✧</span>
                <span className="tiny-tag">
                  ტვინის ვარჯიში, მეგობრული ქაოსი.
                </span>
              </div>
            </section>
            <section className="home-actions">
              <button
                className="primary large"
                onClick={() => {
                  setScreen("create");
                  setError("");
                }}
              >
                <Plus size={22} /> თამაშის შექმნა
              </button>
              <div className="divider">
                <span>ან შეუერთდი მეგობრებს</span>
              </div>
              <div className="join-row">
                <input
                  aria-label="ოთხნიშნა კოდი"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="ოთხნიშნა კოდი"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
                <button
                  className="secondary"
                  onClick={() => {
                    setScreen("join");
                    setError("");
                  }}
                >
                  შესვლა
                </button>
              </div>
              <button className="scan-button" onClick={() => setScanner(true)}>
                <QrCode size={21} /> დაასკანერე QR კოდი
              </button>
            </section>
            <footer>
              <span>მეგობრები + ფანტაზია = კარგი საღამო</span>
              {install ? (
                <button
                  onClick={async () => {
                    await install.prompt();
                    setInstall(null);
                  }}
                >
                  <Download size={16} /> დააყენე ტელეფონზე
                </button>
              ) : (
                <button onClick={() => setRules(true)}>
                  როგორ დავაყენო ტელეფონზე?
                </button>
              )}
            </footer>
          </>
        )}
        {!game && screen === "create" && (
          <section className="panel setup">
            <button className="text-button" onClick={() => setScreen("home")}>
              მთავარი გვერდი
            </button>
            <span className="eyebrow">შენი თამაში, შენი წესები</span>
            <h1>რას ვიხსენებთ?</h1>
            <p>ჩამოწერე კატეგორიები და მოიწვიე მეგობრები.</p>
            {nameField}
            <div className="section-label">
              კატეგორიები <span>{categories.length} ველი</span>
            </div>
            <div className="category-list">
              {categories.map((c, i) => (
                <div className="category-edit" key={i}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <input
                    aria-label={`კატეგორია ${i + 1}`}
                    maxLength={80}
                    value={c}
                    placeholder="მაგალითად, ფილმი"
                    onChange={(e) =>
                      setCategories(
                        categories.map((v, j) =>
                          i === j ? e.target.value : v,
                        ),
                      )
                    }
                  />
                  <button
                    className="icon"
                    disabled={categories.length === 1}
                    aria-label="ველის წაშლა"
                    onClick={() =>
                      setCategories(categories.filter((_, j) => j !== i))
                    }
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </div>
            <button
              className="add-field"
              disabled={categories.some((c) => !c.trim())}
              onClick={() => setCategories([...categories, ""])}
            >
              <Plus size={19} /> დაამატე ველი
            </button>
            <fieldset className="timer-settings">
              <legend>
                <Timer size={18} /> რაუნდის ტაიმერი
              </legend>
              <p>მშვიდად ვფიქრობთ თუ ტვინს ვაჩქარებთ?</p>
              <div className="timer-options">
                {timerOptions.map((seconds) => (
                  <button
                    type="button"
                    key={seconds}
                    aria-pressed={timerSeconds === seconds}
                    onClick={() => setTimerSeconds(seconds)}
                  >
                    {seconds ? `${seconds} წამი` : "გამორთული"}
                  </button>
                ))}
              </div>
            </fieldset>
            <button
              className="primary full"
              disabled={busy}
              onClick={() => enter(true)}
            >
              {busy ? "ოთახი იქმნება…" : "ბმულის შექმნა"}
            </button>
          </section>
        )}
        {!game && screen === "join" && (
          <section className="panel setup">
            <button className="text-button" onClick={() => setScreen("home")}>
              მთავარი გვერდი
            </button>
            <span className="eyebrow">ადგილი შენთვისაც არის</span>
            <h1>შემოუერთდი თამაშს</h1>
            <p>გაგვეცანი და მზად იყავი პირველი ასოსთვის.</p>
            {nameField}
            <label className="field">
              ოთახის კოდი
              <input
                inputMode="numeric"
                maxLength={4}
                value={code}
                placeholder="მაგალითად, 4821"
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </label>
            <button
              className="primary full"
              disabled={busy}
              onClick={() => enter(false)}
            >
              {busy ? "გიერთდებით…" : "თამაშში შესვლა"}
            </button>
          </section>
        )}
        {game && !finished && game.phase === "lobby" && (
          <section className="panel lobby">
            <span className="eyebrow">მეგობრები გზაში არიან</span>
            <h1>შეკრების ადგილი</h1>
            <p>გაუზიარე ბმული, კოდი ან ეს QR.</p>
            <div className="timer-summary">
              <Timer size={16} />
              {game.timerSeconds
                ? `${game.timerSeconds} წამი თითო რაუნდზე — ჩქარა, მაგრამ ქართულად!`
                : "ტაიმერი გამორთულია — ფიქრს ვაცდით"}
            </div>
            <div className="invite">
              <img src={qr} alt="ოთახის QR კოდი" />
              <span className="muted">ოთახის კოდი</span>
              <strong className="room-code">{session?.code}</strong>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${location.origin}/?room=${session?.code}`,
                    );
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setError("ბმულის კოპირება ვერ მოხერხდა. გამოიყენე კოდი.");
                  }
                }}
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}{" "}
                {copied ? "დაკოპირებულია" : "ბმულის კოპირება"}
              </button>
            </div>
            <div className="section-label">
              <span>
                <Users size={18} /> მოთამაშეები
              </span>
              <span>{game.players.length}</span>
            </div>
            <div className="players">
              {game.players.map((p, i) => (
                <div className="player" key={p.id}>
                  <span className={"avatar color-" + (i % 4)}>{p.name[0]}</span>
                  <strong>
                    {p.name}
                    {p.id === me ? " (შენ)" : ""}
                    <small>
                      {p.id === game.host
                        ? "თამაშის შემქმნელი"
                        : p.online
                          ? "მზადაა სათამაშოდ"
                          : "კავშირი წყდება"}
                    </small>
                  </strong>
                  <span className={"presence " + (p.online ? "online" : "")} />
                </div>
              ))}
            </div>
            <div className="chips">
              {game.categories.map((c, i) => (
                <span key={i}>{c}</span>
              ))}
            </div>
            {host ? (
              <button
                className="primary full"
                disabled={!connected}
                onClick={() => send({ type: "start" })}
              >
                <Play size={19} /> ყველა აქ ვართ — დავიწყოთ
              </button>
            ) : (
              <div className="notice">
                დაელოდე შემქმნელს — თამაში მალე დაიწყება.
              </div>
            )}
          </section>
        )}
        {game &&
          !finished &&
          (game.phase === "ready" || game.phase === "playing") && (
            <section className="play-screen">
              <div className="round-bar">
                <span>
                  რაუნდი{" "}
                  {game.phase === "ready"
                    ? game.rounds.length + 1
                    : game.rounds.length}
                </span>
                <span>
                  <Users size={17} /> {game.players.length} მოთამაშე
                </span>
              </div>
              <div className="game-toolbar">
                <button
                  className="secondary"
                  disabled={game.phase !== "ready" || !connected}
                  onClick={() => send({ type: "letter" })}
                >
                  <Shuffle size={18} /> აირჩიე ასო
                </button>
                <button
                  className="stop"
                  disabled={game.phase !== "playing" || !connected || timeUp}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    held.current = false;
                    hold.current = setTimeout(() => {
                      held.current = true;
                      stop(true);
                    }, 1200);
                  }}
                  onPointerUp={() => {
                    if (hold.current) clearTimeout(hold.current);
                  }}
                  onPointerCancel={() => {
                    if (hold.current) clearTimeout(hold.current);
                  }}
                  onClick={() => {
                    if (!held.current) stop();
                  }}
                >
                  სტოპ <span>■</span>
                </button>
              </div>
              <div className="active-letter">
                <span>
                  {game.phase === "playing"
                    ? "ამ ასოზე ვთამაშობთ"
                    : "ერთი ასოთი იწყება ყველაფერი"}
                </span>
                <strong>
                  {game.phase === "playing" ? current?.letter : "?"}
                </strong>
                <p>
                  {game.phase === "playing"
                    ? "სისწრაფე კარგია. ფანტაზია — უკეთესი."
                    : "ნებისმიერს შეუძლია ასოს არჩევა"}
                </p>
              </div>
              {!!game.timerSeconds && (
                <div
                  className={
                    "round-timer " +
                    (remainingSeconds !== null && remainingSeconds <= 10
                      ? "urgent"
                      : "")
                  }
                >
                  <div>
                    <span>
                      <Timer size={18} />
                      {game.phase === "ready"
                        ? "საათი ასოს არჩევისას ჩაირთვება"
                        : timeUp
                          ? "დრო ამოიწურა — კალმები მაგიდაზე!"
                          : remainingSeconds! <= 10
                            ? "ტვინო, ახლა შენი დროა!"
                            : "დრო მიდის, იდეები მოდის"}
                    </span>
                    <strong role="timer" aria-label="დარჩენილი დრო">
                      {game.phase === "ready"
                        ? game.timerSeconds
                        : remainingSeconds}
                      <small>წმ</small>
                    </strong>
                  </div>
                  <div className="timer-track">
                    <span
                      style={{
                        width: `${game.phase === "ready" ? 100 : ((remainingSeconds || 0) / game.timerSeconds) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              )}
              <div className="answer-list">
                {game.categories.map((c, i) => (
                  <label className="field answer" key={i}>
                    <span>
                      {c}
                      <small>{String(i + 1).padStart(2, "0")}</small>
                    </span>
                    <div className="answer-input">
                      <b>{game.phase === "playing" ? current?.letter : "·"}</b>
                      <input
                        ref={(el) => {
                          inputs.current[i] = el;
                        }}
                        aria-label={c}
                        disabled={
                          game.phase !== "playing" || !connected || timeUp
                        }
                        value={answers[i] || ""}
                        maxLength={160}
                        placeholder={
                          game.phase === "playing"
                            ? "გააგრძელე სიტყვა…"
                            : "ჯერ ასო ავირჩიოთ"
                        }
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint={
                          i === game.categories.length - 1 ? "done" : "next"
                        }
                        onChange={(e) => changeAnswer(i, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            inputs.current[i + 1]?.focus();
                            if (i === game.categories.length - 1)
                              inputs.current[i]?.blur();
                          }
                        }}
                      />
                      {answers[i]?.trim() && <Check size={18} />}
                    </div>
                  </label>
                ))}
              </div>
              <p className="hint">
                სიტყვა ვერ მოიფიქრე? „სტოპს“ 1.2 წამით დააჭირე.
              </p>
            </section>
          )}
        {game && (finished || game.phase === "review") && (
          <section className="results">
            <div className="eyebrow">
              {finished ? "ესეც თქვენი საღამოს ისტორია" : "კალმები მაგიდაზე!"}
            </div>
            <h1>{finished ? "თამაშის შედეგები" : "შევაჯამოთ რაუნდი"}</h1>
            <p>
              {finished
                ? "მონაცემები სერვერიდან წაშლილია."
                : current?.stopReason === "timer"
                  ? "დრო ამოიწურა! ტვინებს შესვენება, ქულებს — დათვლა."
                  : `${game.players.find((p) => p.id === current?.stoppedBy)?.name} ამბობს: სტოპ! ახლა ქულების დროა.`}
            </p>
            <div className="leaderboard">
              {[...game.players]
                .sort((a, b) => total(game, b.id) - total(game, a.id))
                .map((p, i) => (
                  <button
                    type="button"
                    className={
                      "leader " + (p.id === selectedPlayer ? "is-selected" : "")
                    }
                    key={p.id}
                    aria-pressed={p.id === selectedPlayer}
                    aria-label={`${p.name}${p.id === me ? " (შენ)" : ""} — ცხრილის ნახვა`}
                    onClick={() =>
                      setTableSelection({ key: tableKey, player: p.id })
                    }
                  >
                    <span>{i === 0 ? <Trophy size={20} /> : i + 1}</span>
                    <strong>
                      {p.name}
                      {p.id === me ? " (შენ)" : ""}
                    </strong>
                    <b>
                      {total(game, p.id)}
                      <small>ჯამი</small>
                    </b>
                  </button>
                ))}
            </div>
            <div className="table-help">
              {selectedPlayer === me && !finished
                ? "შენს სიტყვას მიუწერე ქულა: 0, 5, 10 ან 15."
                : `${tablePlayers[0]?.name || ""} — ყველა რაუნდი და ქულა`}
              <small>ცხრილი მარჯვნივაც გრძელდება</small>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="sticky">კატეგორია</th>
                    {game.rounds.flatMap((r, ri) =>
                      tablePlayers.map((p) => (
                        <th key={ri + p.id}>
                          <span>
                            რაუნდი {ri + 1} · {r.letter}
                          </span>
                          <strong>{p.name}</strong>
                        </th>
                      )),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {game.categories.map((c, ci) => (
                    <tr key={ci}>
                      <th className="sticky">{c}</th>
                      {game.rounds.flatMap((r, ri) =>
                        tablePlayers.map((p) => (
                          <td key={ri + p.id}>
                            <div className="word">
                              {r.answers[p.id]?.[ci]?.trim()
                                ? r.letter + r.answers[p.id][ci]
                                : "—"}
                              <b
                                className={
                                  "score-badge " +
                                  (r.scores[p.id]?.[ci] === null
                                    ? "pending"
                                    : "")
                                }
                              >
                                {r.scores[p.id]?.[ci] ?? "?"}
                              </b>
                            </div>
                            {!finished &&
                              ri === roundIndex &&
                              p.id === me &&
                              r.answers[p.id]?.[ci]?.trim() && (
                                <div className="score-picker">
                                  {[0, 5, 10, 15].map((v) => (
                                    <button
                                      className={
                                        r.scores[p.id][ci] === v
                                          ? "selected"
                                          : ""
                                      }
                                      key={v}
                                      onClick={() =>
                                        send({
                                          type: "score",
                                          index: ci,
                                          value: v,
                                        })
                                      }
                                    >
                                      {v}
                                    </button>
                                  ))}
                                </div>
                              )}
                            {r.answers[p.id]?.[ci]?.trim() && (
                              <WordReactions
                                votes={r.reactions?.[`${p.id}:${ci}`] || {}}
                                me={me}
                                players={game.players}
                                disabled={!connected || finished}
                                onReact={(emoji) =>
                                  send({
                                    type: "reaction",
                                    round: ri + 1,
                                    player: p.id,
                                    index: ci,
                                    emoji,
                                  })
                                }
                              />
                            )}
                          </td>
                        )),
                      )}
                    </tr>
                  ))}
                  <tr className="sum-row">
                    <th className="sticky">რაუნდის ჯამი</th>
                    {game.rounds.flatMap((_, ri) =>
                      tablePlayers.map((p) => (
                        <td key={ri + p.id}>{total(game, p.id, ri)}</td>
                      )),
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
            {allReviewed && (
              <div className="round-winner">
                <Trophy size={23} />
                <div>
                  <strong>
                    {winners(game, finished ? undefined : roundIndex)
                      .map((p) => p.name)
                      .join(" და ")}
                  </strong>
                  <span>
                    {finished ? "თამაშის გამარჯვებული" : "რაუნდის გამარჯვებული"}{" "}
                    ·{" "}
                    {total(
                      game,
                      winners(game, finished ? undefined : roundIndex)[0].id,
                      finished ? undefined : roundIndex,
                    )}{" "}
                    ქულა
                  </span>
                </div>
              </div>
            )}
            {!finished && allReviewed && (
              <button
                className="secondary full share-result"
                onClick={() =>
                  setShareData({
                    game: structuredClone(game),
                    round: roundIndex,
                  })
                }
              >
                <Share2 size={18} /> რაუნდის ბარათის გაზიარება
              </button>
            )}
            {finished ? (
              <button className="primary full" onClick={reset}>
                მთავარ გვერდზე დაბრუნება
              </button>
            ) : (
              <>
                {!allReviewed && (
                  <div className="notice">
                    ველოდებით ქულებს —{" "}
                    {
                      game.players.filter((p) =>
                        current?.scores[p.id]?.every((s) => s !== null),
                      ).length
                    }
                    /{game.players.length} მოთამაშე მზადაა
                  </div>
                )}
                {host ? (
                  <div className="result-actions">
                    <button
                      className="primary"
                      disabled={
                        !allReviewed ||
                        !connected ||
                        game.used.length === alphabet.length
                      }
                      onClick={() => send({ type: "next" })}
                    >
                      შემდეგი რაუნდი
                    </button>
                    <button
                      className="secondary"
                      disabled={!allReviewed || !connected}
                      onClick={() => send({ type: "finish" })}
                    >
                      თამაშის დასრულება
                    </button>
                  </div>
                ) : (
                  <div className="notice">
                    შემდეგ რაუნდს თამაშის შემქმნელი დაიწყებს.
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {game && !connected && !finished && (
          <button className="text-button full" onClick={reset}>
            <LogOut size={16} /> მთავარზე დაბრუნება
          </button>
        )}
      </main>
      {celebrate && game && (
        <div
          className={
            "celebration " +
            (winners(game, finished ? undefined : roundIndex).some(
              (p) => p.id === me,
            )
              ? "personal"
              : "")
          }
        >
          <div className="confetti">✦ ✧ ✦ ✧ ✦</div>
          <Trophy size={60} />
          <h2>
            {winners(game, finished ? undefined : roundIndex).some(
              (p) => p.id === me,
            )
              ? "შენ ეს შეძელი!"
              : finished
                ? "თამაშის გამარჯვებული"
                : "რაუნდის გამარჯვებული"}
          </h2>
          <strong>
            {winners(game, finished ? undefined : roundIndex)
              .map((p) => p.name)
              .join(" და ")}
          </strong>
          <p>
            {total(
              game,
              winners(game, finished ? undefined : roundIndex)[0].id,
              finished ? undefined : roundIndex,
            )}{" "}
            ქულა
          </p>
        </div>
      )}
      {shareData && !finished && !celebrate && (
        <div className="modal-backdrop" onClick={() => setShareData(null)}>
          <section
            className="modal share-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close icon"
              aria-label="ბარათის დახურვა"
              onClick={() => setShareData(null)}
            >
              <X />
            </button>
            <Share2 size={28} />
            <h2 id="share-title">შედეგები ჩატში წავიდეს!</h2>
            <p>
              {shareData.round === undefined
                ? "თამაში დასრულდა. ეს ბარათი მხოლოდ შენს ეკრანზე დარჩა — ბაზაში ყველაფერი წაშლილია."
                : "სიტყვები თქვენია. ტრაბახიც თქვენზე იყოს."}
            </p>
            {cardUrl ? (
              <img
                className="result-card-preview"
                src={cardUrl}
                alt="ქალაქობანას შედეგების ბარათი მოთამაშეების სახელებითა და ქულებით"
              />
            ) : (
              !cardError && (
                <div className="notice" role="status">
                  ბარათი მზადდება…
                </div>
              )
            )}
            {cardError && (
              <p role="alert" className="card-error">
                {cardError}
              </p>
            )}
            <div className="card-actions">
              <button
                className="primary"
                disabled={!cardFile}
                onClick={shareCard}
              >
                <Share2 size={18} /> გაზიარება
              </button>
              <button
                className="secondary"
                disabled={!cardFile}
                onClick={downloadCard}
              >
                <Download size={18} /> შენახვა
              </button>
            </div>
            <small>
              თუ პირდაპირ გაზიარებას ბრაუზერი ვერ ხსნის, ბარათი სურათად
              შეინახება.
            </small>
          </section>
        </div>
      )}
      {scanner && (
        <div className="modal-backdrop">
          <section className="modal">
            <button
              className="close icon"
              onClick={() => setScanner(false)}
              aria-label="კამერის დახურვა"
            >
              <X />
            </button>
            <Camera size={30} />
            <h2>დაასკანერე QR კოდი</h2>
            <video ref={video} playsInline muted />
            <p>მოაქციე მეგობრის QR კოდი კამერის ჩარჩოში.</p>
            <button
              className="secondary full"
              onClick={() => {
                setScanner(false);
                setScreen("join");
              }}
            >
              კოდით შესვლა
            </button>
          </section>
        </div>
      )}
      {rules && (
        <div className="modal-backdrop" onClick={() => setRules(false)}>
          <section className="modal rules" onClick={(e) => e.stopPropagation()}>
            <button
              className="close icon"
              onClick={() => setRules(false)}
              aria-label="დახურვა"
            >
              <X />
            </button>
            <BookOpen size={28} />
            <h2>
              მარტივი წესები.
              <br />
              დიდი ამბიციები.
            </h2>
            <p>
              შექმენი კატეგორიები და მოიწვიე მეგობრები ბმულით, QR-ით ან ოთხნიშნა
              კოდით. შემქმნელი იწყებს თამაშს, ასოს კი ნებისმიერი ირჩევს.
            </p>
            <p>
              პირველი ასო უკვე წერია — გააგრძელე სიტყვა. Enter შემდეგ ველზე
              გადაგიყვანს. ვინც დაასრულებს, აჭერს „სტოპს“. გამოტოვებული ველის
              შემთხვევაში დააჭირე და გააჩერე 1.2 წამით.
            </p>
            <div className="rules-points">
              <span>
                <b>15</b> მხოლოდ შენ გაქვს პასუხი
              </span>
              <span>
                <b>10</b> განსხვავებული სიტყვები
              </span>
              <span>
                <b>5</b> ერთნაირი სიტყვები
              </span>
              <span>
                <b>0</b> ცარიელი ან უარყოფილი პასუხი
              </span>
            </div>
            <p>
              ქულებს თითოეული საკუთარ სიტყვებს უწერს, მეგობრებთან შეთანხმებით.
              შემდეგ რაუნდსა და დასრულებას შემქმნელი მართავს. ოთახი 24 საათის
              უმოქმედობის შემდეგ იშლება.
            </p>
            <h3>მეტი სიცილი, ცოტა ნაკლები ფიქრის დრო</h3>
            <p>
              შემქმნელს შეუძლია აირჩიოს 30, 60 ან 90 წამი. დრო ასოს არჩევიდან
              ითვლება და ამოწურვისას ყველას პასუხები იკეტება. ტაიმერის
              გამორთვისას ისევ „სტოპით“ თამაშობთ.
            </p>
            <p>
              სიტყვასთან 😂, 👏 ან 🤔 რეაქცია აირჩიე. ხელმეორედ დაჭერა მას
              წაშლის; სხვა რეაქცია წინას შეცვლის. რეაქციები ქულებს არ ცვლის.
              დასრულებული რაუნდისა და თამაშის შედეგი ბარათად შეგიძლია შეინახო ან
              გააზიარო.
            </p>
            <h3>ტელეფონზე დაყენება</h3>
            <p>
              iPhone-ზე: Safari → გაზიარება → „Add to Home Screen“. Android-ზე:
              ბრაუზერის მენიუ → „Install app“ ან „Add to Home screen“. თამაშს
              ინტერნეტი სჭირდება.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
function WordReactions({
  votes,
  me,
  players,
  disabled,
  onReact,
}: {
  votes: Record<string, Reaction>;
  me: string;
  players: Player[];
  disabled: boolean;
  onReact: (emoji: Reaction) => void;
}) {
  const labels = {
    "😂": "გამეცინა",
    "👏": "ყოჩაღ",
    "🤔": "ეს მართლა არსებობს?",
  };
  return (
    <div className="word-reactions" role="group" aria-label="სიტყვის რეაქციები">
      {reactionEmojis.map((emoji) => {
        const people = players.filter((p) => votes[p.id] === emoji);
        return (
          <button
            key={emoji}
            type="button"
            aria-label={`${emoji} — ${labels[emoji]}${people.length ? `, ${people.length} რეაქცია` : ""}`}
            aria-pressed={votes[me] === emoji}
            title={
              people.length
                ? people.map((p) => p.name).join(", ")
                : labels[emoji]
            }
            disabled={disabled}
            onClick={() => onReact(emoji)}
          >
            <span>{emoji}</span>
            {people.length > 0 && <small>{people.length}</small>}
          </button>
        );
      })}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

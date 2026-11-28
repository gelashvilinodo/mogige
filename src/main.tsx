import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Target,
  Sun,
  Moon,
  BookOpen,
  LogOut,
  Wifi,
  WifiOff,
  Plus,
  Hash,
  Users,
  Camera,
  Share2,
  Copy,
  Check,
  X,
  Trophy,
  Play,
  Flame,
  Snowflake,
  Search,
  RotateCcw,
  Flag,
  Download,
  Shuffle,
  Eye,
  CheckCircle2,
} from "lucide-react";
import QRCode from "qrcode";
import "@fontsource-variable/noto-sans-georgian";
import { points, best, tries, heat, heatLevel, type Game } from "./game";
import { readSession, useRoom, type Session } from "./use-room";
import { QrScanner } from "./QrScanner";
import { useInstall } from "./use-install";
import { words } from "./words";
import "./style.css";
import { useEmbedded, leaveSharedRoom } from "./embedded";
import { Victory, prepareVictorySound } from "./victory";
const starters = [
  ...new Set(
    words
      .filter(
        (w) =>
          ["animals", "food", "objects", "people", "places"].includes(
            w.category,
          ) &&
          w.difficulty !== "hard" &&
          /^[ა-ჰ]{2,32}$/.test(w.text),
      )
      .map((w) => w.text),
  ),
];
function saved(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current!,
      previous = document.activeElement as HTMLElement,
      old = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close.current();
      }}
    >
      <div className="modal-content">
        <div className="section-heading">
          <h2>{title}</h2>
          <button
            className="icon-button"
            aria-label="ფანჯრის დახურვა"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Rules({ close }: { close: () => void }) {
  return (
    <Modal title="როგორ ვითამაშოთ" onClose={close}>
      <div className="rules">
        <p>
          <strong>ერთი სიტყვა, ბევრი ვარაუდი.</strong> შეკრიბეთ მინიმუმ 3
          მეგობარი და შემოდით ერთ ოთახში სხვადასხვა ტელეფონიდან.
        </p>
        <h3>საიდუმლო სიტყვა</h3>
        <p>
          პირველ რაუნდში სიტყვას მასპინძელი ირჩევს. ჩაწერე ერთი ქართული სიტყვა
          საწყისი ფორმით, მაგალითად „ტელეფონი“. შეგიძლია შემოთავაზებული სიტყვაც
          აირჩიო. მომფიქრებელი ამ რაუნდში არ გამოიცნობს და სხვებს არ უნდა
          უკარნახოს.
        </p>
        <h3>ცივა თუ ცხელა?</h3>
        <p>
          დანარჩენები ტელეფონებში წერენ ვარაუდებს. თამაში აფასებს მათ
          მნიშვნელობით სიახლოვეს 0–99%-ით: რაც უფრო მაღალია შედეგი, მით უფრო
          ახლოს ხარ. ასოების დამთხვევა არ ითვლება.
        </p>
        <p>
          პროცენტი თამაშის მინიშნებაა და არა ზუსტი მეცნიერული საზომი. შეფასება
          შეიძლება მოულოდნელიც იყოს. ერთი და იგივე წყვილს შენახული შეფასება
          ექნება, რომ ყველა მოთამაშისთვის თანაბარი იყოს.
        </p>
        <h3>გამარჯვება და ქულები</h3>
        <p>
          100% მხოლოდ ზუსტ სიტყვას ენიჭება. პირველი სწორი პასუხი, რომელსაც
          სერვერი მიიღებს, იგებს რაუნდს და იღებს 1 ქულას. შემდეგ საიდუმლო
          სიტყვას გამარჯვებული ირჩევს. სინონიმი შეიძლება ძალიან ახლოს იყოს,
          თუმცა ზუსტი პასუხი არ იყოს.
        </p>
        <h3>მცდელობები</h3>
        <p>
          თითოეული მოთამაშე მიმდინარე რაუნდში მხოლოდ საკუთარ სიტყვებს ხედავს;
          საერთო ცხრილში ჩანს ყველას საუკეთესო პროცენტი. დაელოდე სიტყვის
          შეფასებას და შემდეგ სცადე ახალი. უკვე შეფასებული სიტყვის გამეორება არ
          გჭირდება. დაუდასტურებელ სიტყვას ან კავშირის შეცდომას 0% არ მიენიჭება.
        </p>
        <h3>თამაშის მართვა</h3>
        <p>
          წამზომი არ არის. რაუნდს მასპინძელი ან მომფიქრებელი გამოტოვებს ქულის
          გარეშე. თამაშს მასპინძელი ღილაკით ასრულებს. შედეგებიდან შეგიძლიათ
          ლობიში დაბრუნება და ხელახალი თამაში.
        </p>
        <p>
          ახალი მოთამაშე მხოლოდ ლობიში შემოდის. დროებით გათიშული მონაწილე იმავე
          ჩანართში დაბრუნდება. მასპინძლის მართვა 15 წამში გადაეცემა ონლაინ
          მოთამაშეს. ოთახი ბოლო მოქმედებიდან 24 საათში იწურება.
        </p>
      </div>
    </Modal>
  );
}
function History({ game }: { game: Game }) {
  return (
    <section className="panel history">
      <h2>რაუნდების ისტორია</h2>
      {game.rounds.map(
        (r, i) =>
          r.endedAt && (
            <div className="history-row" key={r.id}>
              <span className="round-number">{i + 1}</span>
              <div>
                <strong>{r.word || "სიტყვა არ არჩეულა"}</strong>
                <small>
                  მოიფიქრა: {game.players.find((p) => p.id === r.setter)?.name}
                </small>
              </div>
              <span>
                {r.winner
                  ? game.players.find((p) => p.id === r.winner)?.name
                  : r.reason === "finish"
                    ? "დასრულდა"
                    : "გამოტოვებულია"}
                {r.winner && <small>+1 ქულა</small>}
              </span>
            </div>
          ),
      )}
    </section>
  );
}
function App() {
  const [theme, setTheme] = useState(() => saved("mogige.theme", "dark")),
    [view, setView] = useState<"create" | "join">(() =>
      new URLSearchParams(location.search).has("room") ? "join" : "create",
    ),
    [name, setName] = useState(() => saved("axlosxar.name")),
    [code, setCode] = useState(
      () => new URLSearchParams(location.search).get("room") || "",
    ),
    [session, setSession] = useState<Session | null>(readSession);
  const [rules, setRules] = useState(false),
    [scanner, setScanner] = useState(false),
    [scanned, setScanned] = useState(false),
    [share, setShare] = useState(false),
    [qr, setQr] = useState(""),
    [copied, setCopied] = useState(false),
    [busy, setBusy] = useState(false),
    [homeError, setHomeError] = useState(""),
    [word, setWord] = useState(""),
    [guess, setGuess] = useState(""),
    [confirm, setConfirm] = useState<"leave" | "skip" | "finish" | null>(null),
    [aiConfigured, setAiConfigured] = useState<boolean | null>(null),
    [installHelp, setInstallHelp] = useState(false);
  const {
      game: g,
      connected,
      error,
      setError,
      send,
      terminal,
    } = useRoom(session),
    { installed, install } = useInstall();
  const guessList = useRef<HTMLDivElement>(null);
  const [sortBy, setSortBy] = useState<"time" | "heat">("time");
  const input = useRef<HTMLInputElement>(null),
    r = g?.rounds.at(-1),
    me = g?.players.find((p) => p.id === session?.id),
    host = g?.host === session?.id,
    setter = r?.setter === session?.id;
  const own = r?.guesses.filter((x) => x.player === session?.id) || [],
    pending = own.some((x) => x.status === "pending"),
    myBest =
      r?.progress?.[session?.id || ""]?.best || best(r, session?.id || "");
  const bestGuess = own.reduce<(typeof own)[number] | undefined>(
    (top, item) => item.status === "scored" && (!top || item.score! > top.score!) ? item : top,
    undefined,
  );
  useEffect(() => {
    const list = guessList.current;
    if (list) list.scrollTop = sortBy === "time" ? list.scrollHeight : 0;
  }, [r?.id, own.length, own.at(-1)?.status, sortBy]);
  const shown =
    sortBy === "heat"
      ? [...own].sort(
          (a, b) =>
            (b.status === "pending" ? 101 : b.score ?? -1) -
            (a.status === "pending" ? 101 : a.score ?? -1),
        )
      : own;
  const latest = own.at(-1)?.id;
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const update = () => {
      const viewport = window.visualViewport;
      root.style.setProperty("--game-viewport-bottom", `${(viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight)}px`);
      root.style.setProperty("--game-viewport-height", `${viewport?.height || window.innerHeight}px`);
      root.toggleAttribute("data-guess-focused", !!input.current && document.activeElement === input.current);
      if (input.current && document.activeElement === input.current && guessList.current) {
        guessList.current.scrollTop = guessList.current.scrollHeight;
      }
    };
    let frame = 0;
    let settling = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      clearTimeout(settling);
      frame = requestAnimationFrame(update);
      settling = window.setTimeout(update, 180);
    };
    update();
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    window.addEventListener("resize", schedule);
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settling);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      root.removeAttribute("data-guess-focused");
    };
  }, [g?.phase, r?.id]);
  const sorted = g
    ? [...g.players].sort(
        (a, b) =>
          points(g, b.id) - points(g, a.id) ||
          (r?.progress?.[b.id]?.best || 0) - (r?.progress?.[a.id]?.best || 0),
      )
    : [];
  async function refreshStatus() {
    try {
      const response = await fetch("/api/status");
      const data = (await response.json()) as { aiConfigured: boolean };
      setAiConfigured(!!data.aiConfigured);
    } catch {
      setAiConfigured(null);
    }
  }
  useEffect(() => {
    void refreshStatus();
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("mogige.theme", theme);
    } catch {}
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#121820" : "#f4f6f8");
  }, [theme]);
  useEffect(() => {
    setWord("");
    setGuess("");
    setConfirm(null);
    window.scrollTo({ top: 0 });
  }, [g?.phase, r?.id]);
  useEffect(() => {
    if (!share || !session) return;
    let alive = true;
    setQr("");
    QRCode.toDataURL(`${location.origin}/?room=${session.code}`, {
      width: 240,
      margin: 2,
      color: { dark: "#121820", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [share, session?.code]);
  function leave() {
    if (window.parent !== window) { leaveSharedRoom(); return; }
    setSession(null);
    sessionStorage.removeItem("mogige.session");
    history.replaceState(null, "", "/");
    setCode("");
    setView("create");
    setConfirm(null);
  }
  function act(type: string, data: Record<string, unknown> = {}) {
    setError("");
    if (!connected || !send({ type, ...(r ? { round: r.id } : {}), ...data }))
      setError("დაელოდე კავშირის აღდგენას");
  }
  async function enter(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setHomeError("");
    try {
      if (!name.trim()) throw Error("ჩაწერე შენი სახელი");
      if (view === "join" && !/^\d{4}$/.test(code))
        throw Error("ჩაწერე ოთახის ოთხნიშნა კოდი");
      const res = await fetch(
        view === "create" ? "/api/create" : `/api/rooms/${code}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        },
      );
      const data = (await res.json()) as Session & { error?: string };
      if (!res.ok) throw Error(data.error || "ოთახში შესვლა ვერ მოხერხდა");
      const next = { ...data, code: data.code || code };
      sessionStorage.setItem("mogige.session", JSON.stringify(next));
      try {
        localStorage.setItem("axlosxar.name", name.trim());
      } catch {}
      history.replaceState(null, "", `/?room=${next.code}`);
      setSession(next);
    } catch (e) {
      setHomeError(e instanceof Error ? e.message : "კავშირი ვერ დამყარდა");
    } finally {
      setBusy(false);
    }
  }
  function submitGuess(value = guess) {
    if (!value.trim() || pending) return;
    prepareVictorySound();
    act("guess", { word: value, id: crypto.randomUUID() });
    setGuess("");
    input.current?.focus();
  }
  useEmbedded(setTheme, () => setRules(true), g?.phase);
  const invite = session ? `${location.origin}/?room=${session.code}` : "",
    allReady =
      g && g.players.length >= 3 && g.players.every((p) => p.ready && p.online);
  return (
    <>
      <Victory game={g} player={session?.id} />
      <header>
        <div className="header-inner">
          <button
            className="brand"
            aria-label="მთავარ გვერდზე დაბრუნება"
            onClick={() => (session ? setConfirm("leave") : setView("create"))}
          >
            <span className="brand-mark">
              <Target size={25} />
            </span>
            <span>
              ახლოს ხარ<span className="brand-sub">სიტყვების თამაში</span>
            </span>
          </button>
          <div className="header-actions">
            {session && (
              <span
                className={`connection ${connected ? "ok" : ""}`}
                role="status"
              >
                {connected ? <Wifi size={16} /> : <WifiOff size={16} />}
                <span>{connected ? "კავშირშია" : "კავშირის აღდგენა"}</span>
              </span>
            )}
            {!session && !installed && (
              <button
                className="icon-button"
                aria-label="აპლიკაციის დაყენება"
                onClick={async () => {
                  if (!(await install())) setInstallHelp(true);
                }}
              >
                <Download size={21} />
              </button>
            )}
            <button
              className="icon-button"
              aria-label="თამაშის წესები"
              onClick={() => setRules(true)}
            >
              <BookOpen size={21} />
            </button>
            <button
              className="icon-button"
              aria-label={theme === "dark" ? "დღის რეჟიმი" : "ღამის რეჟიმი"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={21} /> : <Moon size={21} />}
            </button>
            {session && (
              <button
                className="icon-button"
                aria-label="ოთახიდან გასვლა"
                onClick={() => setConfirm("leave")}
              >
                <LogOut size={20} />
              </button>
            )}
          </div>
        </div>
      </header>
      <main
        className={
          !session ? "home" : g?.phase === "lobby" ? "lobby-main" : "game-main"
        }
      >
        {!session ? (
          <>
            <section className="hero">
              <div className="eyebrow">
                <span />
                მეგობრები · სიტყვები · აღმოჩენა
              </div>
              <h1>
                სიტყვა იმალება.
                <br />
                <span>შენ ახლოს ხარ.</span>
              </h1>
              <p>
                ერთი მეგობარი სიტყვას მოიფიქრებს.
                <br className="desktop-break" /> შენ ყოველი ვარაუდით
                მიუახლოვდები.
              </p>
              <div className="word-orbit" aria-hidden="true">
                <div className="orbit-ring one" />
                <div className="orbit-ring two" />
                <Target size={44} />
                <span className="orbit-word cold">ცივა · 12%</span>
                <span className="orbit-word warm">თბება · 56%</span>
                <span className="orbit-word hot">ახლოს ხარ · 94%</span>
              </div>
            </section>
            <section className="panel entry-panel">
              <div className="entry-tabs">
                <button
                  className={view === "create" ? "active" : ""}
                  onClick={() => {
                    setView("create");
                    setHomeError("");
                  }}
                >
                  <Plus size={18} />
                  შექმენი ოთახი
                </button>
                <button
                  className={view === "join" ? "active" : ""}
                  onClick={() => {
                    setView("join");
                    setHomeError("");
                  }}
                >
                  <Hash size={18} />
                  შემოდი ოთახში
                </button>
              </div>
              <form onSubmit={enter}>
                <label>
                  შენი სახელი
                  <input
                    name="name"
                    autoComplete="nickname"
                    value={name}
                    maxLength={40}
                    required
                    placeholder="რას დაგიძახებთ?"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {view === "join" ? (
                  <>
                    <label>
                      ოთახის კოდი ან მოწვევის ბმული
                      <input
                        name="room"
                        value={code}
                        required
                        autoComplete="off"
                        placeholder="მაგალითად: 1234"
                        onChange={(e) => {
                          try {
                            const url = new URL(e.target.value);
                            setCode(url.searchParams.get("room") || "");
                          } catch {
                            setCode(
                              e.target.value.replace(/\D/g, "").slice(0, 4),
                            );
                          }
                        }}
                      />
                    </label>
                    <button
                      className="secondary full scan-button"
                      type="button"
                      onClick={() => setScanner(true)}
                    >
                      <Camera size={18} />
                      QR-ის დასკანერება
                    </button>
                    {scanned && (
                      <p className="hint" role="status">
                        კოდი ამოიკითხა. ჩაწერე სახელი და შემოდი ოთახში.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="game-promise">
                    <span className="mode-icon">
                      <Users size={24} />
                    </span>
                    <div>
                      <strong>ყველა თავის ტელეფონში</strong>
                      <p>
                        მინიმუმ 3 მეგობარი. ერთი ოთახი.
                        <br />
                        არც წამზომი, არც გადმოწერა.
                      </p>
                    </div>
                  </div>
                )}
                {homeError && (
                  <div className="error" role="alert">
                    {homeError}
                  </div>
                )}
                <button className="primary full" disabled={busy}>
                  {busy ? (
                    <span className="spinner" />
                  ) : view === "create" ? (
                    <Plus size={19} />
                  ) : (
                    <Users size={19} />
                  )}{" "}
                  {busy
                    ? "მოიცადე…"
                    : view === "create"
                      ? "შექმენი და მოიწვიე მეგობრები"
                      : "შედი ოთახში"}
                </button>
              </form>
              <button
                className="text-button full"
                onClick={() => setRules(true)}
              >
                <BookOpen size={16} />
                პირველად თამაშობ? ნახე წესები
              </button>
            </section>
            <div className="home-note">
              <Target size={17} />
              ყოველი ვარაუდი ახალი მინიშნებაა
              <span>ქართულად · მეგობრებთან ერთად</span>
            </div>
          </>
        ) : !g ? (
          <div className="empty-state">
            <span className="spinner" />
            <h2>{terminal ? "ოთახი მიუწვდომელია" : "ოთახში შევდივართ…"}</h2>
            <p>{error || "ვამყარებთ კავშირს თამაშთან."}</p>
            <button className="secondary" onClick={leave}>
              მთავარზე დაბრუნება
            </button>
          </div>
        ) : (
          <>
            <div className="room-top">
              <div>
                <span className="eyebrow">ახლოს ხარ</span>
                <h1>
                  {g.phase === "lobby"
                    ? "შევიკრიბოთ და დავიწყოთ"
                    : g.phase === "finished"
                      ? "რა კარგი თამაში იყო!"
                      : `რაუნდი ${g.rounds.length}`}
                </h1>
              </div>
              <button
                className="room-code"
                aria-label={`ოთახის კოდი ${g.code}, მოწვევა`}
                onClick={() => setShare(true)}
              >
                <span>ოთახი</span>
                <strong>{g.code}</strong>
                <Share2 size={17} />
              </button>
            </div>
            {(error || !connected) && (
              <div className={error ? "error" : "notice"} role="alert">
                {error || "კავშირი აღდგენის პროცესშია. ცოტა მოიცადე."}
                {error && (
                  <button
                    className="icon-button"
                    aria-label="შეტყობინების დახურვა"
                    onClick={() => setError("")}
                  >
                    <X size={17} />
                  </button>
                )}
                {terminal && (
                  <button className="secondary small-button" onClick={leave}>
                    მთავარზე
                  </button>
                )}
              </div>
            )}
            {g.phase === "lobby" ? (
              <div className="lobby-grid">
                <section className="panel">
                  <div className="section-heading">
                    <h2>
                      მოთამაშეები{" "}
                      <span className="count">{g.players.length}/30</span>
                    </h2>
                    <button
                      className="icon-button"
                      aria-label="მეგობრების მოწვევა"
                      onClick={() => setShare(true)}
                    >
                      <Share2 size={20} />
                    </button>
                  </div>
                  <p className="hint">
                    საჭიროა მინიმუმ 3 მოთამაშე. დაწყებამდე ყველამ მონიშნეთ
                    მზადყოფნა.
                  </p>
                  <div className="player-list">
                    {g.players.map((p, i) => (
                      <div className="player-row" key={p.id}>
                        <span className={`avatar tone-${i % 4}`}>
                          {p.name[0]}
                        </span>
                        <div className="player-name">
                          <strong>
                            {p.name}
                            {p.id === me?.id && <small> (შენ)</small>}
                          </strong>
                          <small>
                            {p.id === g.host
                              ? "მასპინძელი"
                              : p.online
                                ? "ოთახშია"
                                : "კავშირი გაწყდა"}
                          </small>
                        </div>
                        <span
                          className={`ready-label ${p.ready && p.online ? "is-ready" : ""}`}
                        >
                          {p.ready && p.online ? (
                            <>
                              <Check size={15} />
                              მზადაა
                            </>
                          ) : p.online ? (
                            "ელოდება"
                          ) : (
                            "ოფლაინ"
                          )}
                        </span>
                        {host && p.id !== me?.id && (
                          <button
                            className="icon-button"
                            disabled={!connected}
                            aria-label={`${p.name} — ოთახიდან წაშლა`}
                            onClick={() => act("remove", { player: p.id })}
                          >
                            <X size={17} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    className="secondary full ready-button"
                    disabled={!connected}
                    onClick={() => act("ready", { ready: !me?.ready })}
                  >
                    <CheckCircle2 size={19} />
                    {me?.ready ? "მზად ვარ — სტატუსის შეცვლა" : "მზად ვარ"}
                  </button>
                  <button
                    className="secondary full invite-button"
                    onClick={() => setShare(true)}
                  >
                    <Share2 size={18} />
                    მოიწვიე მეგობრები
                  </button>
                </section>
                <div className="lobby-settings">
                  <section className="panel">
                    <span className="aside-icon">
                      <Target size={28} />
                    </span>
                    <h2>მიჰყევი სიტყვას</h2>
                    <p>
                      პირველ სიტყვას მასპინძელი მოიფიქრებს. დანარჩენები
                      ვარაუდებს შეიყვანთ და ნახავთ, რამდენად ახლოს ხართ.
                    </p>
                    <div className="how-row">
                      <Snowflake size={19} />
                      <span>შორი კავშირი — დაბალი პროცენტი</span>
                    </div>
                    <div className="how-row">
                      <Flame size={19} />
                      <span>ახლო მნიშვნელობა — მაღალი პროცენტი</span>
                    </div>
                    <div className="how-row">
                      <Trophy size={19} />
                      <span>ზუსტი სიტყვა — 100% და 1 ქულა</span>
                    </div>
                  </section>
                  {aiConfigured === false && (
                    <div className="notice setup-notice">
                      <span>
                        სიტყვების შეფასება ჯერ არ არის ჩართული. მანამდე
                        მეგობრები მოიწვიე.
                      </span>
                      <button
                        className="secondary small-button"
                        onClick={() => void refreshStatus()}
                      >
                        განახლება
                      </button>
                    </div>
                  )}
                  <div className="start-panel">
                    {host ? (
                      <>
                        <button
                          className="primary full"
                          disabled={
                            !connected || !allReady || aiConfigured === false
                          }
                          onClick={() => act("start")}
                        >
                          <Play size={19} />
                          დავიწყოთ თამაში
                        </button>
                        <p className="hint">
                          {allReady
                            ? "ყველა მზადაა. პირველ სიტყვას შენ აირჩევ."
                            : "დაელოდე მინიმუმ 3 ონლაინ და მზად მყოფ მოთამაშეს."}
                        </p>
                      </>
                    ) : (
                      <p className="notice">
                        {me?.ready
                          ? "დაელოდე მასპინძლის მიერ თამაშის დაწყებას."
                          : "როცა მოემზადები, მონიშნე მზადყოფნა."}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : g.phase === "finished" ? (
              <>
                <section className="panel final-hero">
                  <span className="trophy-mark">
                    <Trophy size={38} />
                  </span>
                  <div className="eyebrow">თამაში დასრულებულია</div>
                  <h2>
                    {sorted
                      .filter(
                        (p) => points(g, p.id) === points(g, sorted[0].id),
                      )
                      .map((p) => p.name)
                      .join(" · ")}
                  </h2>
                  <p>
                    {g.rounds.filter((x) => x.startedAt).length} რაუნდი ·{" "}
                    {g.rounds.filter((x) => x.winner).length} გამოცნობილი სიტყვა
                  </p>
                  {host ? (
                    <button
                      className="primary"
                      disabled={!connected}
                      onClick={() => act("rematch")}
                    >
                      <RotateCcw size={18} />
                      კვლავ ვითამაშოთ
                    </button>
                  ) : (
                    <p className="hint">ხელახალ თამაშს მასპინძელი გახსნის.</p>
                  )}
                  <button className="text-button" onClick={leave}>
                    მთავარ გვერდზე დაბრუნება
                  </button>
                </section>
                <div className="results-grid">
                  <section className="panel">
                    <h2>საბოლოო შედეგები</h2>
                    {sorted.map((p, i) => (
                      <div className="score-row" key={p.id}>
                        <span>
                          {i + 1}. {p.name}
                          <small className="stat-meta">
                            {tries(g, p.id)} შეფასებული მცდელობა
                          </small>
                        </span>
                        <strong>{points(g, p.id)} ქულა</strong>
                      </div>
                    ))}
                  </section>
                  <History game={g} />
                </div>
              </>
            ) : (
              <>
                <div className="score-strip" aria-label="ქულები">
                  {g.players.map((p) => (
                    <div
                      className={`score-chip ${r?.setter === p.id ? "active" : ""}`}
                      key={p.id}
                    >
                      {r?.setter === p.id && <Eye size={15} />}
                      <span>{p.name}</span>
                      <strong>{points(g, p.id)}</strong>
                    </div>
                  ))}
                </div>
                <div className="word-game-grid">
                  <section className="guess-main">
                    {g.phase === "review" ? (
                      <section className={`panel round-result ${r?.winner ? "victory-result" : ""}`}>
                        <span className="trophy-mark">
                          <Trophy size={33} />
                        </span>
                        <div className="eyebrow">საიდუმლო სიტყვა იყო</div>
                        <h2 className="secret-result">
                          {r?.word || "სიტყვა არ არჩეულა"}
                        </h2>
                        <h3>
                          {r?.winner
                            ? `${g.players.find((p) => p.id === r.winner)?.name} გამოიცნო!`
                            : "რაუნდი გამოტოვებულია"}
                        </h3>
                        <p>
                          {r?.winner
                            ? "გამარჯვებული იღებს 1 ქულას და შემდეგ სიტყვას თვითონ მოიფიქრებს."
                            : "ქულა არავის დაემატა. შემდეგ სიტყვას სხვა მოთამაშე მოიფიქრებს."}
                        </p>
                        {host || r?.winner === me?.id ? (
                          <button
                            className="primary full"
                            disabled={!connected}
                            onClick={() => act("next")}
                          >
                            <Play size={18} />
                            შემდეგი რაუნდი
                          </button>
                        ) : (
                          <p className="hint">
                            დაელოდე შემდეგი რაუნდის გახსნას.
                          </p>
                        )}
                      </section>
                    ) : g.phase === "choosing" ? (
                      <section className="panel choosing-panel">
                        <span className="aside-icon">
                          <Target size={30} />
                        </span>
                        <div className="eyebrow">
                          {setter
                            ? "შენი საიდუმლო სიტყვა"
                            : "სიტყვა ჯერ იმალება"}
                        </div>
                        <h2>
                          {setter
                            ? "რა უნდა გამოვიცნოთ?"
                            : `${g.players.find((p) => p.id === r?.setter)?.name} სიტყვას ირჩევს`}
                        </h2>
                        <p>
                          {setter
                            ? "ჩაწერე ერთი ქართული სიტყვა საწყისი ფორმით. ამ რაუნდში შენ დამკვირვებელი იქნები."
                            : "მომფიქრებელი ამ რაუნდში პასუხებს არ აგზავნის. მალე გამოცნობას დაიწყებ."}
                        </p>
                        {setter ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              act("set-word", { word });
                            }}
                          >
                            <label>
                              საიდუმლო სიტყვა
                              <input
                                value={word}
                                maxLength={32}
                                autoComplete="off"
                                placeholder="მაგალითად: ტელეფონი"
                                disabled={!connected || !!r?.checking}
                                onChange={(e) => setWord(e.target.value)}
                              />
                            </label>
                            <div className="secret-actions">
                              <button
                                type="button"
                                className="secondary"
                                disabled={!!r?.checking}
                                onClick={() =>
                                  setWord(
                                    starters[
                                      Math.floor(
                                        Math.random() * starters.length,
                                      )
                                    ],
                                  )
                                }
                              >
                                <Shuffle size={17} />
                                შემომთავაზე
                              </button>
                              <button
                                className="primary"
                                disabled={
                                  !connected || !word.trim() || !!r?.checking
                                }
                              >
                                {r?.checking ? (
                                  <span className="spinner" />
                                ) : (
                                  <Play size={17} />
                                )}{" "}
                                {r?.checking
                                  ? "სიტყვა მოწმდება…"
                                  : "დავიწყოთ გამოცნობა"}
                              </button>
                            </div>
                            <p className="hint">
                              მხოლოდ შენ ხედავ არჩეულ სიტყვას. სინონიმების
                              ნაცვლად ზუსტად ეს სიტყვა უნდა გამოიცნონ.
                            </p>
                          </form>
                        ) : (
                          <div className="waiting-word">
                            <span className="spinner" />
                            <span>
                              {r?.checking
                                ? "სიტყვა მოწმდება…"
                                : "დაელოდე სიტყვის არჩევას…"}
                            </span>
                          </div>
                        )}
                      </section>
                    ) : setter ? (
                      <section className="panel setter-panel">
                        <span className="aside-icon">
                          <Eye size={28} />
                        </span>
                        <div className="eyebrow">სიტყვა მხოლოდ შენ იცი</div>
                        <h2 className="secret-result">{r?.word}</h2>
                        <p>
                          მეგობრები გამოცნობას ცდილობენ. ამ რაუნდში შენ პასუხებს
                          ვერ გააგზავნი — არ უკარნახო!
                        </p>
                        <div className="tip">
                          ცხრილში ჩანს მათი საუკეთესო შედეგები. გამარჯვებული
                          შემდეგ სიტყვას მოიფიქრებს.
                        </div>
                      </section>
                    ) : (
                      <>
                        <section
                          className={`panel guess-panel heat-${heatLevel(myBest)}`}
                        >
                          <div className="section-heading">
                            <div>
                              <span className="eyebrow">
                                შენი საუკეთესო შედეგი
                              </span>
                              <h2 className="best-number">
                                {myBest}
                                <small>%</small>
                              </h2>
                            </div>
                            <span
                              className={`heat-icon ${myBest >= 65 ? "hot" : "cold"}`}
                            >
                              {myBest >= 65 ? (
                                <Flame size={30} />
                              ) : (
                                <Snowflake size={30} />
                              )}
                            </span>
                          </div>
                          <div
                            className="heat-track"
                            role="progressbar"
                            aria-label="სიტყვასთან სიახლოვე"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={myBest}
                          >
                            <span style={{ width: `${myBest}%` }} />
                          </div>
                          <p className="heat-label">
                            {bestGuess ? <><strong className="best-word">{bestGuess.text}</strong><span> · {heat(myBest)}</span></> : "პირველი ვარაუდით დაიწყე"}
                          </p>
                        <section className="guesses-panel" aria-label="შენი მცდელობები">
                          <div className="section-heading">
                            <h2>
                              შენი მცდელობები{" "}
                              <span className="count">{own.length}</span>
                            </h2>
                            {own.length > 1 && (
                              <div
                                className="sort-toggle"
                                role="group"
                                aria-label="დალაგება"
                              >
                                <button
                                  className={sortBy === "time" ? "active" : ""}
                                  onPointerDown={(e) => e.preventDefault()}
                                  onClick={() => setSortBy("time")}
                                >
                                  ახალი
                                </button>
                                <button
                                  className={sortBy === "heat" ? "active" : ""}
                                  onPointerDown={(e) => e.preventDefault()}
                                  onClick={() => setSortBy("heat")}
                                >
                                  <Flame size={12} /> ცხელი
                                </button>
                              </div>
                            )}
                          </div>
                          {!own.length ? (
                            <div className="guesses-empty">
                              <Target size={29} />
                              <p>
                                ერთი სიტყვით დაიწყე.
                                <br />
                                ყოველი ვარაუდი ახალ მიმართულებას გაჩვენებს.
                              </p>
                            </div>
                          ) : (
                            <div className="guess-list" ref={guessList} tabIndex={0} aria-label="მცდელობები ძველიდან ახლისკენ">
                              {shown.map((x) => (
                                  <div
                                    className={`guess-row ${x.status === "scored" ? `heat-${heatLevel(x.score || 0)}` : ""} ${x.status === "scored" && x.score! >= 65 ? "near" : ""} ${x.id === latest ? "latest" : ""}`}
                                    key={x.id}
                                  >
                                    {x.status === "scored" && (
                                      <span
                                        className="guess-bar"
                                        style={{ width: `${x.score}%` }}
                                        aria-hidden
                                      />
                                    )}
                                    <div>
                                      <strong>{x.text}</strong>
                                      <small>
                                        {x.status === "scored"
                                          ? heat(x.score || 0)
                                          : x.status === "pending"
                                            ? "შეფასება მიმდინარეობს"
                                            : x.message}
                                      </small>
                                    </div>
                                    {x.status === "pending" ? (
                                      <span className="spinner" />
                                    ) : x.status === "scored" ? (
                                      <strong className="guess-percent">
                                        {x.score}%
                                      </strong>
                                    ) : x.status === "failed" ? (
                                      <button
                                        className="secondary small-button"
                                        disabled={!connected || pending}
                                        onClick={() => submitGuess(x.text)}
                                      >
                                        გაიმეორე
                                      </button>
                                    ) : (
                                      <span className="invalid-label">
                                        უცნობია
                                      </span>
                                    )}
                                  </div>
                                ))}
                            </div>
                          )}
                        </section>
                          <form
                            className="guess-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              submitGuess();
                            }}
                          >
                            <label>
                              <span className="guess-input-label">შენი ვარაუდი</span>
                              <input
                                ref={input}
                                value={guess}
                                maxLength={32}
                                autoComplete="off"
                                autoCapitalize="none"
                                placeholder="ჩაწერე ერთი ქართული სიტყვა"
                                disabled={!connected}
                                enterKeyHint="send"
                                onChange={(e) => setGuess(e.target.value)}
                              />
                            </label>
                            <button
                              className="primary full"
                              onPointerDown={(e) => e.preventDefault()}
                              disabled={!connected || pending || !guess.trim()}
                            >
                              {pending ? (
                                <span className="spinner" />
                              ) : (
                                <Search size={19} />
                              )}{" "}
                              {pending
                                ? "სიტყვა ფასდება…"
                                : "რამდენად ახლოს ვარ?"}
                            </button>
                          </form>
                          <p className="hint">
                            გამოიყენე საწყისი ფორმა. მხოლოდ ზუსტი პასუხი იგებს.
                          </p>
                        </section>

                      </>
                    )}
                  </section>
                  <aside className="play-aside">
                    <section className="panel standings">
                      <div className="section-heading">
                        <h2>ვინ უახლოვდება?</h2>
                        <Users size={20} />
                      </div>
                      {sorted.map((p, i) => (
                        <div className="standing-row" key={p.id}>
                          <span className={`avatar tone-${i % 4}`}>
                            {p.name[0]}
                          </span>
                          <div>
                            <strong>
                              {p.name}
                              {p.id === me?.id && <small> (შენ)</small>}
                            </strong>
                            <small>
                              {p.id === r?.setter
                                ? "სიტყვის მომფიქრებელი"
                                : `${r?.progress?.[p.id]?.attempts || 0} მცდელობა`}
                            </small>
                          </div>
                          <strong>
                            {p.id === r?.setter ? (
                              <Eye size={17} />
                            ) : (
                              <>{r?.progress?.[p.id]?.best || 0}%</>
                            )}
                          </strong>
                        </div>
                      ))}
                    </section>
                    <section className="panel compact-panel">
                      <h3>ოთახში</h3>
                      {g.players.map((p) => (
                        <div className="presence-row" key={p.id}>
                          <span
                            className={`presence-dot ${p.online ? "online" : ""}`}
                          />
                          <span>{p.name}</span>
                          {p.id === g.host && <small>მასპინძელი</small>}
                        </div>
                      ))}
                      {(host || setter) &&
                        ["choosing", "playing"].includes(g.phase) && (
                          <button
                            className="text-button full"
                            disabled={!connected}
                            onClick={() => setConfirm("skip")}
                          >
                            რაუნდის გამოტოვება
                          </button>
                        )}
                      {host && (
                        <button
                          className="text-button finish-button"
                          disabled={!connected}
                          onClick={() => setConfirm("finish")}
                        >
                          <Flag size={17} />
                          თამაშის დასრულება
                        </button>
                      )}
                    </section>
                  </aside>
                </div>
                {g.rounds.some((x) => x.endedAt) && (
                  <details className="history-details">
                    <summary>
                      რაუნდების ისტორია<span>+</span>
                    </summary>
                    <History game={g} />
                  </details>
                )}
              </>
            )}
          </>
        )}
      </main>
      {rules && <Rules close={() => setRules(false)} />}
      {scanner && (
        <Modal title="ოთახის QR-ის სკანირება" onClose={() => setScanner(false)}>
          <QrScanner
            onScan={(value) => {
              setCode(value);
              setView("join");
              setScanned(true);
              setHomeError("");
              setScanner(false);
            }}
          />
        </Modal>
      )}
      {share && session && (
        <Modal title="მოიწვიე მეგობრები" onClose={() => setShare(false)}>
          <p>
            გააზიარე ოთხნიშნა კოდი ან ბმული. დაყენებული ვებაპიდან მეგობარს
            შეუძლია ამ QR-ის დასკანერებაც.
          </p>
          <div className="share-code">{session.code}</div>
          {qr && (
            <img
              className="qr"
              src={qr}
              alt="ოთახის მოწვევის QR კოდი"
              width={240}
              height={240}
            />
          )}
          <label>
            მოწვევის ბმული
            <input
              readOnly
              value={invite}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
          <button
            className="primary full"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(invite);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setError("ბმული ხელით მონიშნე და დააკოპირე.");
              }
            }}
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}{" "}
            {copied ? "დაკოპირებულია" : "ბმულის კოპირება"}
          </button>
          {!!navigator.share && (
            <button
              className="secondary full"
              onClick={async () => {
                try {
                  await navigator.share({
                    title: "ახლოს ხარ",
                    text: "შემოგვიერთდი თამაშში!",
                    url: invite,
                  });
                } catch {}
              }}
            >
              <Share2 size={18} />
              გაზიარება
            </button>
          )}
        </Modal>
      )}
      {confirm && (
        <Modal
          title={
            confirm === "leave"
              ? "გახვალ ოთახიდან?"
              : confirm === "finish"
                ? "დავასრულოთ თამაში?"
                : "გამოვტოვოთ რაუნდი?"
          }
          onClose={() => setConfirm(null)}
        >
          <p>
            {confirm === "leave"
              ? "შენი მოთამაშე ოთახში დარჩება. დაბრუნების შესანარჩუნებლად შეგიძლია უბრალოდ ეს ფანჯარა ღია დატოვო."
              : confirm === "finish"
                ? "ყველას ეჩვენება საბოლოო ქულები. მიმდინარე რაუნდში ქულა აღარ დაემატება."
                : "ამ რაუნდში ქულა არ დაემატება. შემდეგი სიტყვა სხვა მოთამაშეს გადაეცემა."}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setConfirm(null)}>
              გაუქმება
            </button>
            <button
              className="primary"
              onClick={() => {
                if (confirm === "leave") leave();
                else act(confirm);
                setConfirm(null);
              }}
            >
              {confirm === "leave"
                ? "გასვლა"
                : confirm === "finish"
                  ? "დასრულება"
                  : "გამოტოვება"}
            </button>
          </div>
        </Modal>
      )}
      {installHelp && (
        <Modal
          title="დააყენე „ახლოს ხარ“"
          onClose={() => setInstallHelp(false)}
        >
          <img
            src="/icons/icon-192.png"
            alt="ახლოს ხარ — ლოგო"
            width={72}
            height={72}
            style={{ borderRadius: 20 }}
          />
          <p>თამაში მთავარ ეკრანზე გამოჩნდება საკუთარი სახელითა და ლოგოთი.</p>
          <h3>აიფონი და აიპადი</h3>
          <p>
            საფარიში გახსენი გაზიარება და აირჩიე მთავარ ეკრანზე დამატება.
            შესაბამისი არჩევანის არსებობისას ჩართე ვებაპლიკაციად გახსნა.
          </p>
          <h3>ანდროიდი და კომპიუტერი</h3>
          <p>
            ქრომის ან ეჯის მენიუში აირჩიე აპლიკაციის დაყენება ან მთავარ ეკრანზე
            დამატება.
          </p>
          <p className="hint">
            დაყენებას HTTPS მისამართი სჭირდება. თამაშს ინტერნეტკავშირი სჭირდება.
          </p>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

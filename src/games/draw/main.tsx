import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Download,
  Camera,
  Sun,
  Moon,
  Pencil,
  Users,
  Plus,
  Hash,
  Copy,
  Check,
  Share2,
  BookOpen,
  X,
  Play,
  Trophy,
  LogOut,
  Shuffle,
  Trash2,
  Wifi,
  WifiOff,
  Flag,
  Eye,
  Clock,
  RotateCcw,
  ChevronDown,
  CheckCircle2,
  Send,
  MessageCircle,
  PartyPopper,
} from "lucide-react";
import QRCode from "qrcode";
import "@fontsource-variable/noto-sans-georgian";
import { DrawingCanvas } from "./Canvas";
import {
  defaultSettings,
  score,
  guessed,
  wordChanges,
  formatScore,
  teamScore,
  drawn,
  eligibleWinners,
  minimum,
  nextDrawer,
  canGuess,
  type Settings,
  type PublicGame,
  type Team,
} from "./game";
import { categoryNames, difficultyNames } from "../../word-labels";
import { readSession, useRoom, type Session } from "./use-room";
import "./style.css";
import { PartyCelebration } from "../../victory";
import { useEmbedded, leaveSharedRoom } from "../../embedded";
import { useInstall } from "../../use-install";
import { QrScanner } from "../../QrScanner";
function saved(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement as HTMLElement;
    el.showModal();
    const old = document.body.style.overflow;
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
          ერთი ხატავს, დანარჩენები გამოიცნობენ. გამოცნობის ორი გზაა:
        </p>
        <p>
          <strong>ერთად ხართ?</strong> უბრალოდ დაიძახეთ ხმამაღლა — მხატვარი
          მონიშნავს, ვინ გამოიცნო.
          <br />
          <strong>შორს ხართ?</strong> ჩაწერეთ პასუხი ნახატის ქვეშ. სწორი პასუხი
          თავისით იგებს, ერთასოიან შეცდომაზე კი „თითქმის!“ გამოჩნდება.
        </p>
        <h3>ყველა თავისთვის · მინიმუმ 3</h3>
        <p>
          სიტყვას მხოლოდ მხატვარი ხედავს. ვინც პირველი გამოიცნობს, იღებს 1
          ქულას. დრო შეზღუდული არ არის.
        </p>
        <p>
          დაწყებისას აირჩიეთ: შემდეგ ხატავს გამარჯვებული, ან ყველა ხატავს
          რიგრიგობით. ხმამაღლა გამოცნობისას გამარჯვებული აუცილებლად მონიშნეთ ქულის
          მისანიჭებლად.
        </p>
        <h3>გუნდური თამაში · მინიმუმ 4</h3>
        <p>
          ჯერ შემოდით ოთახში, შემდეგ მასპინძელი შეგანაწილებთ მინიმუმ ორ გუნდში —
          თითოეულში მინიმუმ ორი მოთამაშით. გუნდები მონაცვლეობენ, გუნდის წევრები
          კი რიგრიგობით ხატავენ.
        </p>
        <p>
          სიტყვას ხედავს მხატვარი და ყველა მოწინააღმდეგე. მხატვრის თანაგუნდელები
          სიტყვას ვერ ხედავენ და ცდილობენ გამოცნობას. თანაგუნდელი ჩაწერს
          სწორ პასუხს ან მხატვარი მონიშნავს მას — გუნდი მიიღებს 1 ქულას. მოწინააღმდეგეებმა
          შეამოწმეთ, რომ სიტყვა სწორად გამოიცნეს.
        </p>
        <p>
          არჩეული დრო იწყება მაშინ, როცა მხატვარი დააჭერს „ხატვის დაწყებას“.
          დროის ამოწურვისას რაუნდი მთავრდება ქულის გარეშე. შემდეგი გუნდი
          ავტომატურად განისაზღვრება; მასპინძელი ან წინა მხატვარი ხსნის შემდეგ
          რაუნდს.
        </p>
        <h3>ხატვა და მართვა</h3>
        <p>
          ხატეთ თითით ან მაუსით, შავი ფიქსირებული ფუნჯით. შეგიძლიათ ბოლო ხაზის
          გაუქმება ან დაფის გასუფთავება. ტელეფონის ამოტრიალება საჭირო არ არის.
        </p>
        <p>
          ყოველ ახალ სიტყვაზე ინდივიდუალურად მხატვარს, გუნდურად კი მის გუნდს
          აკლდება 0,5 ქულა, ნულზე ქვემოთაც. ნახატი იშლება; გუნდური დრო თავიდან
          არ იწყება. რაუნდის მთლიანად გამოტოვებისას იცვლება მხატვარი. თამაშს
          მასპინძელი ნებისმიერ რაუნდში ასრულებს ღილაკით. ფრე საერთო გამარჯვებად
          ითვლება.
        </p>
        <h3>თუ კავშირი გაწყდა</h3>
        <p>
          დარჩით გვერდზე ან განაახლეთ — იგივე ჩანართში მოთამაშე და ნახატი
          აღდგება. ხატვა შეაჩერეთ, სანამ კავშირი აღდგება. მასპინძელი თუ 15 წამში
          არ დაბრუნდა, მის ადგილს ონლაინ მოთამაშე დაიკავებს. გათიშული მხატვრის
          რაუნდის გამოტოვება მასპინძელს 15 წამში შეუძლია.
        </p>
        <p>
          ახალი მოთამაშე დაწყებულ თამაშში ვერ შემოვა. დაასრულეთ თამაში და
          დაბრუნდით ლობიში. ოთახი ბოლო მოქმედებიდან 24 საათში იწურება.
        </p>
      </div>
    </Modal>
  );
}
function ModePicker({
  value,
  onChange,
}: {
  value: Settings["mode"];
  onChange: (v: Settings["mode"]) => void;
}) {
  return (
    <div className="mode-picker" role="group" aria-label="თამაშის რეჟიმი">
      <button
        type="button"
        className={`mode-card ${value === "individual" ? "selected" : ""}`}
        aria-pressed={value === "individual"}
        onClick={() => onChange("individual")}
      >
        <span className="mode-icon">
          <Pencil size={22} />
        </span>
        <strong>ყველა თავისთვის</strong>
        <span>გამოიცანი და დააგროვე ქულები</span>
        <small>მინიმუმ 3 მოთამაშე</small>
        {value === "individual" && (
          <CheckCircle2 className="selected-check" size={18} />
        )}
      </button>
      <button
        type="button"
        className={`mode-card ${value === "teams" ? "selected" : ""}`}
        aria-pressed={value === "teams"}
        onClick={() => onChange("teams")}
      >
        <span className="mode-icon violet">
          <Users size={22} />
        </span>
        <strong>გუნდური თამაში</strong>
        <span>დახატეთ და მოიგეთ ერთად</span>
        <small>მინიმუმ 4 მოთამაშე</small>
        {value === "teams" && (
          <CheckCircle2 className="selected-check" size={18} />
        )}
      </button>
    </div>
  );
}
function CustomTime({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input
      aria-label="დრო წამებში"
      type="number"
      min="10"
      max="600"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => {
        const n = Number(draft);
        if (Number.isInteger(n) && n >= 10 && n <= 600) onChange(n);
        else {
          setDraft(String(value));
          e.currentTarget.setCustomValidity("");
        }
      }}
    />
  );
}
function GameSettings({
  value,
  onChange,
  players,
}: {
  value: Settings;
  onChange: (s: Settings) => void;
  players?: PublicGame["players"];
}) {
  return (
    <div className="settings-grid">
      {value.mode === "individual" ? (
        <label>
          შემდეგ ვინ ხატავს?
          <select
            value={value.turnOrder}
            onChange={(e) =>
              onChange({
                ...value,
                turnOrder: e.target.value as Settings["turnOrder"],
              })
            }
          >
            <option value="rotation">ყველა რიგრიგობით</option>
            <option value="winner">გამარჯვებული ხატავს</option>
          </select>
        </label>
      ) : (
        <label>
          ერთი ნახატის დრო
          <select
            value={
              [30, 60, 90, 120].includes(value.seconds)
                ? value.seconds
                : "custom"
            }
            onChange={(e) =>
              onChange({
                ...value,
                seconds:
                  e.target.value === "custom" ? 45 : Number(e.target.value),
              })
            }
          >
            {[30, 60, 90, 120].map((n) => (
              <option key={n} value={n}>
                {n} წამი
              </option>
            ))}
            <option value="custom">სხვა დრო</option>
          </select>
          {![30, 60, 90, 120].includes(value.seconds) && (
            <CustomTime
              value={value.seconds}
              onChange={(seconds) => onChange({ ...value, seconds })}
            />
          )}
        </label>
      )}
      {players && value.mode === "individual" && (
        <label>
          პირველი მხატვარი
          <select
            value={value.first || ""}
            onChange={(e) =>
              onChange({ ...value, first: e.target.value || undefined })
            }
          >
            <option value="">ოთახის შემქმნელი</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        სიტყვების სირთულე
        <select
          value={value.difficulty}
          onChange={(e) =>
            onChange({
              ...value,
              difficulty: e.target.value as Settings["difficulty"],
            })
          }
        >
          <option value="all">ყველა სირთულე</option>
          {Object.entries(difficultyNames).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        კატეგორია
        <select
          value={value.category}
          onChange={(e) =>
            onChange({
              ...value,
              category: e.target.value as Settings["category"],
            })
          }
        >
          <option value="all">ყველა კატეგორია</option>
          {Object.entries(categoryNames).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
function TeamName({
  team,
  onSave,
  disabled,
}: {
  team: Team;
  onSave: (name: string) => void;
  disabled: boolean;
}) {
  const [name, setName] = useState(team.name);
  useEffect(() => setName(team.name), [team.name]);
  return (
    <input
      aria-label={`${team.name} — სახელის შეცვლა`}
      value={name}
      maxLength={40}
      disabled={disabled}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => {
        if (name.trim() && name.trim() !== team.name) onSave(name.trim());
        else setName(team.name);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
function App() {
  const [scanner, setScanner] = useState(false);
  const [scanned, setScanned] = useState(false);
  const { installed, install } = useInstall();
  const [installHelp, setInstallHelp] = useState(false);
  const [theme, setTheme] = useState(() => saved("mogige.theme", "dark")),
    [rules, setRules] = useState(false),
    [view, setView] = useState<"create" | "join">(() =>
      new URLSearchParams(location.search).has("room") ? "join" : "create",
    );
  const [name, setName] = useState(() => saved("daxate.name")),
    [code, setCode] = useState(
      () => new URLSearchParams(location.search).get("room") || "",
    ),
    [options, setOptions] = useState<Settings>(defaultSettings);
  const [session, setSession] = useState<Session | null>(readSession),
    [busy, setBusy] = useState(false),
    [homeError, setHomeError] = useState(""),
    [share, setShare] = useState(false),
    [qr, setQr] = useState(""),
    [copied, setCopied] = useState(false);
  const [confirmation, setConfirmation] = useState<
      "leave" | "finish" | "skip" | "change-word" | null
    >(null),
    [winner, setWinner] = useState<string | null>(null),
    [now, setNow] = useState(Date.now());
  const {
    game: g,
    board,
    connected,
    error,
    setError,
    send,
    offset,
    terminal,
  } = useRoom(session);
  const me = g?.players.find((p) => p.id === session?.id),
    host = g?.host === session?.id,
    r = g?.rounds.at(-1),
    drawer = r?.drawer === session?.id;
  const ready =
    g?.players.every((p) => p.ready && p.online) &&
    g.players.length >= minimum(g) &&
    (g.settings.mode !== "teams" ||
      (g.players.every((p) => p.team) &&
        g.teams.every(
          (t) => g.players.filter((p) => p.team === t.id).length >= 2,
        )));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    persist("mogige.theme", theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#121820" : "#f4f6f8");
  }, [theme]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setWinner(null);
    setConfirmation(null);
    window.scrollTo({ top: 0 });
  }, [g?.phase, r?.id, r?.wordChanges]);
  useEffect(() => {
    if (!share || !session) return;
    let active = true;
    setQr("");
    QRCode.toDataURL(`${location.origin}/?room=${session.code}`, {
      width: 240,
      margin: 2,
      color: { dark: "#121820", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [share, session?.code]);
  async function enter(e: React.FormEvent) {
    e.preventDefault();
    setHomeError("");
    setBusy(true);
    try {
      if (!name.trim()) throw Error("ჩაწერე შენი სახელი");
      if (view === "join" && !/^\d{4}$/.test(code))
        throw Error("ჩაწერე ოთახის ოთხნიშნა კოდი");
      const res = await fetch(
        view === "create" ? "/api/create" : `/api/rooms/${code}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            ...(view === "create" ? { settings: options } : {}),
          }),
        },
      );
      const data = (await res.json()) as Session & { error?: string };
      if (!res.ok) throw Error(data.error || "ოთახში შესვლა ვერ მოხერხდა");
      const next = { ...data, code: data.code || code };
      sessionStorage.setItem("mogige.session", JSON.stringify(next));
      persist("daxate.name", name.trim());
      history.replaceState(null, "", `/?room=${next.code}`);
      setSession(next);
    } catch (e) {
      setHomeError(e instanceof Error ? e.message : "კავშირი ვერ დამყარდა");
    } finally {
      setBusy(false);
    }
  }
  function leave() {
    if (window.parent !== window) { leaveSharedRoom(); return; }
    setSession(null);
    sessionStorage.removeItem("mogige.session");
    history.replaceState(null, "", "/");
    setCode("");
    setView("create");
    setConfirmation(null);
    setHomeError("");
  }
  function act(type: string, data: Record<string, unknown> = {}) {
    setError("");
    if (
      !connected ||
      !send({
        type,
        ...(r ? { round: r.id, wordChanges: r.wordChanges || 0 } : {}),
        ...data,
      })
    )
      setError("ჯერ დაელოდე კავშირის აღდგენას");
  }
  useEmbedded(setTheme, () => setRules(true), g?.phase);
  const invite = session ? `${location.origin}/?room=${session.code}` : "";
  const left = r?.deadline
    ? Math.max(0, Math.ceil((r.deadline - now - offset) / 1000))
    : 0;
  const sorted = g
    ? [...g.players].sort((a, b) => score(g, b.id) - score(g, a.id))
    : [];
  const teams = g
    ? [...g.teams].sort((a, b) => teamScore(g, b.id) - teamScore(g, a.id))
    : [];
  const next = g && g.phase === "review" ? nextDrawer(g) : undefined;
  const lastRound = g?.rounds.at(-1);
  const winningIds = g?.phase === "finished" && lastRound ? g.settings.mode === "teams"
    ? g.players.filter(p => p.team && teamScore(g, p.team) === teamScore(g, teams[0].id)).map(p => p.id)
    : g.players.filter(p => score(g, p.id) === score(g, sorted[0].id)).map(p => p.id)
    : g?.phase === "review" && lastRound?.winner ? g.settings.mode === "teams"
      ? g.players.filter(p => p.team === lastRound.team).map(p => p.id) : [lastRound.winner] : [];
  return (
    <>
      <PartyCelebration event={lastRound ? `${lastRound.id}:${g?.phase}` : undefined} winners={winningIds} player={session?.id}/>
      <header>
        <div className="header-inner">
          <button
            className="brand"
            aria-label="მთავარ გვერდზე დაბრუნება"
            onClick={() =>
              session ? setConfirmation("leave") : setView("create")
            }
          >
            <span className="brand-mark">
              <Pencil size={23} />
            </span>
            <span>
              დახატე<span className="brand-sub">და გამოიცანი</span>
            </span>
          </button>
          <div className="header-actions">
            {!session && !installed && (
              <button
                className="icon-button"
                aria-label="აპლიკაციის დაყენება"
                title="აპლიკაციის დაყენება"
                onClick={async () => {
                  if (!(await install())) setInstallHelp(true);
                }}
              >
                <Download size={21} />
              </button>
            )}
            {session && (
              <span
                className={`connection ${connected ? "ok" : ""}`}
                role="status"
              >
                {connected ? <Wifi size={16} /> : <WifiOff size={16} />}
                <span>{connected ? "კავშირშია" : "კავშირის აღდგენა"}</span>
              </span>
            )}
            <button
              className="icon-button"
              title="თამაშის წესები"
              aria-label="თამაშის წესები"
              onClick={() => setRules(true)}
            >
              <BookOpen size={21} />
            </button>
            <button
              className="icon-button"
              title={theme === "dark" ? "დღის რეჟიმი" : "ღამის რეჟიმი"}
              aria-label={theme === "dark" ? "დღის რეჟიმი" : "ღამის რეჟიმი"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={21} /> : <Moon size={21} />}
            </button>
            {session && (
              <button
                className="icon-button"
                aria-label="ოთახიდან გასვლა"
                onClick={() => setConfirmation("leave")}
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
                მეგობრები · ფანტაზია · გართობა
              </div>
              <h1>
                ერთი ხატავს.
                <br />
                <span>ყველა ერთობა.</span>
              </h1>
              <p>
                არ გჭირდება მხატვრობა — მხოლოდ ფანტაზია.
                <br className="desktop-break" /> შეკრიბე მეგობრები და გამოიცანით
                ერთად.
              </p>
              <div className="hero-doodle" aria-hidden="true">
                <svg viewBox="0 0 300 190">
                  <path d="M49 129c-6-27 9-51 38-52 14-31 58-32 73-8 28-9 57 16 52 43 21 11 18 32-1 43H67c-20 1-30-16-18-26Z" />
                  <path d="m92 106 12-13 10 15m36-1 10-14 12 12m-62 20q27 26 57-1M237 28l5 13 14 2-11 9 2 14-11-8-12 6 4-13-9-11 15 1Zm-205 2 8 14m-17-3 22-7M250 126l14 6m-8-16 1 25" />
                  <path className="accent-path" d="M73 169q64 11 139-1" />
                </svg>
                <span className="doodle-note">მთავარია, გაერთო!</span>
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
                    autoComplete="nickname"
                    name="name"
                    value={name}
                    maxLength={40}
                    placeholder="რას დაგიძახებთ?"
                    required
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {view === "create" ? (
                  <>
                    <div className="field-label">აირჩიე, როგორ ითამაშებთ</div>
                    <ModePicker
                      value={options.mode}
                      onChange={(mode) => setOptions({ ...options, mode })}
                    />
                    <details className="settings-details">
                      <summary>
                        თამაშის პარამეტრები
                        <ChevronDown size={18} />
                      </summary>
                      <GameSettings value={options} onChange={setOptions} />
                    </details>
                  </>
                ) : (
                  <div>
                    <label>
                      ოთახის კოდი ან მოწვევის ბმული
                      <input
                        name="room"
                        value={code}
                        placeholder="მაგალითად: 1234"
                        inputMode="text"
                        autoComplete="off"
                        required
                        onChange={(e) => {
                          const raw = e.target.value;
                          try {
                            const url = new URL(raw);
                            setCode(url.searchParams.get("room") || raw);
                          } catch {
                            setCode(raw.replace(/\D/g, "").slice(0, 4));
                          }
                        }}
                      />
                      <span className="hint">
                        კოდი ოთახის შემქმნელს სთხოვე.
                      </span>
                    </label>
                    <button
                      type="button"
                      className="secondary full scan-button"
                      onClick={() => setScanner(true)}
                    >
                      <Camera size={19} />
                      QR-ის დასკანერება
                    </button>
                    {scanned && (
                      <p className="hint" role="status">
                        ოთახის კოდი ამოიკითხა. ჩაწერე სახელი და დააჭირე „შედი
                        ოთახში“.
                      </p>
                    )}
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
                    <Plus size={20} />
                  ) : (
                    <Users size={20} />
                  )}{" "}
                  {busy
                    ? "მოიცადე…"
                    : view === "create"
                      ? "შექმენი და მოიწვიე მეგობრები"
                      : "შედი ოთახში"}
                </button>
              </form>
            </section>
            <div className="home-note">
              <Users size={17} />
              სხვადასხვა ტელეფონი, ერთი ოთახი<span>არაფერი გადმოსაწერი</span>
            </div>
          </>
        ) : !g ? (
          <div className="empty-state">
            <span className="spinner" />
            <h2>{terminal ? "ოთახი მიუწვდომელია" : "ოთახში შევდივართ…"}</h2>
            <p>{error || "ვამყარებთ უსაფრთხო კავშირს თამაშთან."}</p>
            <button className="secondary" onClick={leave}>
              მთავარზე დაბრუნება
            </button>
          </div>
        ) : (
          <>
            <div className="room-top">
              <div>
                <span className="eyebrow">
                  {g.settings.mode === "teams"
                    ? "გუნდური თამაში"
                    : "ყველა თავისთვის"}
                </span>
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
                onClick={() => setShare(true)}
                aria-label={`ოთახის კოდი ${g.code}, მოწვევა`}
              >
                <span>ოთახი</span>
                <strong>{g.code}</strong>
                <Share2 size={17} />
              </button>
            </div>
            {(error || !connected) && (
              <div className={error ? "error" : "notice"} role="alert">
                {error ||
                  "კავშირი აღდგენის პროცესშია — ხატვა და მართვა დროებით შეჩერებულია."}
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
                    საჭიროა მინიმუმ {minimum(g)} მოთამაშე. დაწყებამდე ყველამ
                    მონიშნეთ მზადყოფნა.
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
                            aria-label={`${p.name} — ოთახიდან წაშლა`}
                            disabled={!connected}
                            onClick={() => act("remove", { player: p.id })}
                          >
                            <X size={17} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    className={`secondary full ${me?.ready ? "ready-button" : ""}`}
                    disabled={!connected}
                    onClick={() => act("ready", { ready: !me?.ready })}
                  >
                    <Check size={19} />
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
                    <div className="section-heading">
                      <h2>თამაშის პარამეტრები</h2>
                      <span className="badge">
                        {host ? "შენ მართავ" : "მასპინძელი მართავს"}
                      </span>
                    </div>
                    <fieldset disabled={!host || !connected}>
                      <ModePicker
                        value={g.settings.mode}
                        onChange={(mode) =>
                          act("settings", { settings: { ...g.settings, mode } })
                        }
                      />
                      <GameSettings
                        value={g.settings}
                        players={g.players}
                        onChange={(settings) => act("settings", { settings })}
                      />
                    </fieldset>
                    <p className="hint">
                      {g.settings.mode === "individual"
                        ? "დრო შეუზღუდავია. სწორი ჩაწერილი პასუხი თავისით იგებს, ხმამაღლა თქმულს მხატვარი მონიშნავს."
                        : "სიტყვას მხატვარი და მოწინააღმდეგეები ხედავენ. თანაგუნდელები ხმამაღლა ან ჩაწერით გამოიცნობენ."}
                    </p>
                  </section>
                  {g.settings.mode === "teams" && (
                    <section className="panel">
                      <div className="section-heading">
                        <h2>გუნდები</h2>
                        {host && (
                          <button
                            className="secondary small-button"
                            disabled={!connected}
                            onClick={() => act("balance")}
                          >
                            <Shuffle size={16} />
                            განაწილება
                          </button>
                        )}
                      </div>
                      <p className="hint">თითოეულ გუნდში მინიმუმ 2 მოთამაშე.</p>
                      <div className="teams-editor">
                        {g.teams.map((t, i) => (
                          <div className={`team-card team-${i % 4}`} key={t.id}>
                            <div className="team-title">
                              <span className="team-dot" />
                              {host ? (
                                <TeamName
                                  team={t}
                                  disabled={!connected}
                                  onSave={(name) =>
                                    act("teams", {
                                      teams: g.teams.map((x) =>
                                        x.id === t.id ? { ...x, name } : x,
                                      ),
                                    })
                                  }
                                />
                              ) : (
                                <strong>{t.name}</strong>
                              )}
                              {host && g.teams.length > 2 && (
                                <button
                                  className="icon-button"
                                  aria-label={`${t.name} — გუნდის წაშლა`}
                                  disabled={!connected}
                                  onClick={() =>
                                    act("teams", {
                                      teams: g.teams.filter(
                                        (x) => x.id !== t.id,
                                      ),
                                    })
                                  }
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                            {g.players
                              .filter((p) => p.team === t.id)
                              .map((p) => (
                                <div className="team-member" key={p.id}>
                                  {p.name}
                                  {p.id === me?.id && <small>შენ</small>}
                                </div>
                              ))}
                            {!g.players.some((p) => p.team === t.id) && (
                              <span className="hint">ჯერ ცარიელია</span>
                            )}
                          </div>
                        ))}
                      </div>
                      {host && (
                        <>
                          <button
                            className="secondary full"
                            disabled={!connected || g.teams.length >= 10}
                            onClick={() =>
                              act("teams", {
                                teams: [
                                  ...g.teams,
                                  {
                                    id: crypto.randomUUID(),
                                    name: `გუნდი ${g.teams.length + 1}`,
                                  },
                                ],
                              })
                            }
                          >
                            <Plus size={17} />
                            გუნდის დამატება
                          </button>
                          <div className="assign-list">
                            {g.players.map((p) => (
                              <label key={p.id}>
                                {p.name}
                                <select
                                  disabled={!connected}
                                  value={p.team || ""}
                                  onChange={(e) =>
                                    act("assign", {
                                      player: p.id,
                                      team: e.target.value,
                                    })
                                  }
                                >
                                  <option value="">გუნდის გარეშე</option>
                                  {g.teams.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                    </section>
                  )}
                  <section className="start-panel">
                    {host ? (
                      <>
                        <button
                          className="primary full"
                          disabled={!connected || !ready}
                          onClick={() => act("start")}
                        >
                          <Play size={20} />
                          დავიწყოთ თამაში
                        </button>
                        <p className="hint">
                          {ready
                            ? "ყველა მზადაა — კარგი თამაში გელოდებათ!"
                            : "დაელოდე საჭირო რაოდენობის მოთამაშეებს, მზადყოფნასა და გუნდების განაწილებას."}
                        </p>
                      </>
                    ) : (
                      <p className="notice">
                        {me?.ready
                          ? "მზად ხარ! დაელოდე, სანამ მასპინძელი თამაშს დაიწყებს."
                          : "როცა მოემზადები, დააჭირე „მზად ვარ“."}
                      </p>
                    )}
                  </section>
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
                    {g.settings.mode === "teams"
                      ? teams
                          .filter(
                            (t) =>
                              teamScore(g, t.id) === teamScore(g, teams[0].id),
                          )
                          .map((t) => t.name)
                          .join(" · ")
                      : sorted
                          .filter(
                            (p) => score(g, p.id) === score(g, sorted[0].id),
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
                      <RotateCcw size={19} />
                      კვლავ ვითამაშოთ — ლობიში დაბრუნება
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
                    {g.settings.mode === "teams" && (
                      <div className="team-results">
                        {teams.map((t, i) => (
                          <div className="score-row" key={t.id}>
                            <span>
                              {i + 1}. {t.name}
                            </span>
                            <strong>
                              {formatScore(teamScore(g, t.id))} ქულა
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="statistics">
                      <div className="stat-header">
                        <span>მოთამაშე</span>
                        <span>დახატა</span>
                        <span>გამოიცნო</span>
                      </div>
                      {sorted.map((p) => (
                        <div className="stat-row" key={p.id}>
                          <span>
                            <strong>{p.name}</strong>
                            <small>
                              {g.settings.mode === "individual"
                                ? `${formatScore(score(g, p.id))} ქულა · `
                                : ""}
                              {wordChanges(g, p.id)} სიტყვის შეცვლა
                            </small>
                            {g.settings.mode === "teams" && (
                              <small>
                                {g.teams.find((t) => t.id === p.team)?.name}
                              </small>
                            )}
                          </span>
                          <span>{drawn(g, p.id)}</span>
                          <strong>{guessed(g, p.id)}</strong>
                        </div>
                      ))}
                    </div>
                  </section>
                  <History game={g} />
                </div>
              </>
            ) : (
              <>
                <div className="score-strip" aria-label="ქულები">
                  {g.settings.mode === "teams"
                    ? g.teams.map((t, i) => (
                        <div
                          className={`score-chip ${r?.team === t.id ? "active" : ""} team-${i % 4}`}
                          key={t.id}
                        >
                          <span className="team-dot" />
                          <span>{t.name}</span>
                          <strong>{formatScore(teamScore(g, t.id))}</strong>
                        </div>
                      ))
                    : g.players.map((p) => (
                        <div
                          className={`score-chip ${r?.drawer === p.id ? "active" : ""}`}
                          key={p.id}
                        >
                          {r?.drawer === p.id && <Pencil size={15} />}
                          <span>{p.name}</span>
                          <strong>{formatScore(score(g, p.id))}</strong>
                        </div>
                      ))}
                </div>
                <div className="play-grid">
                  <section className="board-panel">
                    <div className="round-bar">
                      <div>
                        <span className="eyebrow">
                          {g.phase === "review"
                            ? "რაუნდი დასრულდა"
                            : g.phase === "ready"
                              ? "ხატვისთვის ემზადება"
                              : "ახლა ხატავს"}
                        </span>
                        <strong>
                          {g.players.find((p) => p.id === r?.drawer)?.name}
                          {drawer && " (შენ)"}
                        </strong>
                        {g.settings.mode === "teams" && (
                          <small>
                            {g.teams.find((t) => t.id === r?.team)?.name}
                          </small>
                        )}
                      </div>
                      {g.settings.mode === "teams" && (
                        <div
                          className={`timer ${g.phase === "playing" && left <= 10 ? "urgent" : ""}`}
                        >
                          <Clock size={19} />
                          <strong>
                            {g.phase === "ready"
                              ? `${g.settings.seconds} წმ`
                              : g.phase === "playing"
                                ? `${left} წმ`
                                : "დასრულდა"}
                          </strong>
                        </div>
                      )}
                    </div>
                    <div className={`word-banner ${r?.word ? "revealed" : ""}`}>
                      {r?.word ? (
                        <>
                          <Eye size={18} />
                          <span>
                            {g.phase === "review"
                              ? "სიტყვა იყო"
                              : drawer
                                ? "შენი სიტყვაა"
                                : "სიტყვა · მოწინააღმდეგეებისთვის"}
                            <strong>{r.word}</strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <Eye size={18} />
                          <span>
                            სიტყვა დამალულია<strong>გამოიცანი ნახატით!</strong>
                          </span>
                        </>
                      )}
                    </div>
                    {drawer &&
                      (g.phase === "ready" || g.phase === "playing") && (
                        <button
                          className="secondary full change-word-button"
                          disabled={!connected}
                          onClick={() => setConfirmation("change-word")}
                        >
                          ახალი სიტყვა · −0,5 ქულა
                        </button>
                      )}
                    {!!r?.wordChanges && (
                      <p className="hint word-penalty">
                        სიტყვა შეიცვალა {r.wordChanges}-ჯერ ·{" "}
                        {g.settings.mode === "teams" ? "გუნდის" : "მხატვრის"}{" "}
                        ჯარიმა: −{formatScore(r.wordChanges * 0.5)} ქულა
                      </p>
                    )}
                    {g.phase === "ready" && (
                      <div className="ready-overlay panel">
                        <Pencil size={32} />
                        <h2>
                          {drawer
                            ? "მზად ხარ დასახატად?"
                            : "დაველოდოთ მხატვარს"}
                        </h2>
                        <p>
                          {drawer
                            ? g.settings.mode === "teams"
                              ? "დრო დაიწყება ღილაკზე დაჭერის შემდეგ."
                              : "იჩქარო არ გჭირდება — დრო შეუზღუდავია."
                            : "რაუნდი დაიწყება, როცა მხატვარი მზად იქნება."}
                        </p>
                        {drawer && (
                          <button
                            className="primary"
                            disabled={!connected}
                            onClick={() => act("begin")}
                          >
                            <Play size={18} />
                            ხატვის დაწყება
                          </button>
                        )}
                      </div>
                    )}
                    {g.phase !== "ready" && (
                      <DrawingCanvas
                        board={board}
                        enabled={!!drawer && connected && g.phase === "playing"}
                        send={send}
                      />
                    )}
                    <GuessFeed
                      game={g}
                      me={session?.id}
                      connected={connected}
                      onGuess={(text) => act("guess", { text })}
                    />
                  </section>
                  <aside className="play-aside">
                    <section className="panel action-panel">
                      {g.phase === "review" ? (
                        <>
                          <span className="trophy-mark small">
                            <Trophy size={25} />
                          </span>
                          <h2>
                            {r?.winner
                              ? `${g.players.find((p) => p.id === r.winner)?.name} გამოიცნო!`
                              : r?.reason === "timer"
                                ? "დრო ამოიწურა"
                                : "რაუნდი გამოტოვებულია"}
                          </h2>
                          <p>
                            {r?.winner
                              ? g.settings.mode === "teams"
                                ? `${g.teams.find((t) => t.id === r.team)?.name} იღებს 1 ქულას.`
                                : "გამომცნობი იღებს 1 ქულას."
                              : "ამ რაუნდში ქულა არ დაემატა."}
                          </p>
                          <div className="next-player">
                            <span>შემდეგ ხატავს</span>
                            <strong>{next?.name}</strong>
                            {g.settings.mode === "teams" && (
                              <small>
                                {g.teams.find((t) => t.id === next?.team)?.name}
                              </small>
                            )}
                          </div>
                          {host || drawer ? (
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
                              შემდეგ რაუნდს მასპინძელი ან წინა მხატვარი გახსნის.
                            </p>
                          )}
                        </>
                      ) : drawer ? (
                        <>
                          <h2>ვინ გამოიცნო?</h2>
                          <p>
                            ჩაწერილი სწორი პასუხი თავისით ჩაითვლება. ვინც
                            ხმამაღლა გამოიცნო — ის შენ მონიშნე, 1 ქულას
                            მიიღებს.
                          </p>
                          <div className="winner-list">
                            {eligibleWinners(g).map((p) => (
                              <button
                                className="winner-button"
                                key={p.id}
                                disabled={!connected || g.phase !== "playing"}
                                onClick={() => setWinner(p.id)}
                              >
                                <span className="avatar">{p.name[0]}</span>
                                <strong>{p.name}</strong>
                                <Trophy size={18} />
                              </button>
                            ))}
                          </div>
                          <button
                            className="text-button"
                            disabled={!connected}
                            onClick={() => setConfirmation("skip")}
                          >
                            რაუნდის გამოტოვება
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="aside-icon">
                            <Users size={27} />
                          </span>
                          <h2>
                            {g.settings.mode === "teams" && me?.team !== r?.team
                              ? "შენ აკვირდები"
                              : "შენი ვარაუდი თქვი!"}
                          </h2>
                          <p>
                            {g.settings.mode === "teams" && me?.team !== r?.team
                              ? "სიტყვა შენც იცი. არ უკარნახო — შეამოწმე, რომ აქტიურმა გუნდმა სწორად გამოიცნო."
                              : "ერთად ხართ? დაიძახე ხმამაღლა — მხატვარი მოგნიშნავს. შორს ხართ? ჩაწერე ნახატის ქვეშ — სწორი პასუხი თავისით მოიგებს."}
                          </p>
                          <div className="tip">
                            {g.settings.mode === "teams"
                              ? "პასუხობს მხოლოდ მხატვრის გუნდი."
                              : "არ არის წამზომი — მოიფიქრე თამამად."}
                          </div>
                        </>
                      )}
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
                          {p.id === r?.drawer && <Pencil size={14} />}
                        </div>
                      ))}
                      {host &&
                        !drawer &&
                        !g.players.find((p) => p.id === r?.drawer)?.online &&
                        ["ready", "playing"].includes(g.phase) && (
                          <button
                            className="secondary full small-button"
                            disabled={
                              !connected ||
                              !g.players.find((p) => p.id === r?.drawer)
                                ?.offlineAt ||
                              now + offset <
                                (g.players.find((p) => p.id === r?.drawer)
                                  ?.offlineAt || 0) +
                                  15000
                            }
                            onClick={() => setConfirmation("skip")}
                          >
                            გათიშული მხატვრის გამოტოვება
                          </button>
                        )}
                      {host && (
                        <button
                          className="text-button finish-button"
                          disabled={!connected}
                          onClick={() => setConfirmation("finish")}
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
                      რაუნდების ისტორია
                      <ChevronDown size={18} />
                    </summary>
                    <History game={g} />
                  </details>
                )}
              </>
            )}
          </>
        )}
      </main>
      {installHelp && (
        <Modal title="დააყენე „დახატე“" onClose={() => setInstallHelp(false)}>
          <img
            src="/icons/icon-192.png"
            alt="დახატეს ლოგო"
            width={72}
            height={72}
            style={{ borderRadius: 20 }}
          />
          <p>
            თამაში მთავარ ეკრანზე გამოჩნდება სახელით „დახატე“ და ფანქრის ლოგოთი.
            გახსნისას ცალკე აპლიკაციის ფანჯარაში გაეშვება.
          </p>
          <h3>აიფონი და აიპადი</h3>
          <p>
            გახსენით საიტი საფარიში. გაზიარების მენიუში აირჩიეთ მთავარ ეკრანზე
            დამატება. თუ გამოჩნდება შესაბამისი არჩევანი, ჩართეთ ვებაპლიკაციად
            გახსნა და დაადასტურეთ დამატება.
          </p>
          <h3>ანდროიდი და კომპიუტერი</h3>
          <p>
            ბრაუზერის მენიუში აირჩიეთ აპლიკაციის დაყენება ან მთავარ ეკრანზე
            დამატება. თუ ასეთი არჩევანი არ ჩანს, გახსენით საიტი ქრომში ან ეჯში.
          </p>
          <p className="hint">
            თამაშს ინტერნეტკავშირი სჭირდება. დაყენება ხელმისაწვდომი გახდება
            უსაფრთხო HTTPS მისამართზე გამოქვეყნების შემდეგ; ხელმისაწვდომობა
            ბრაუზერზეც არის დამოკიდებული.
          </p>
        </Modal>
      )}
      {rules && <Rules close={() => setRules(false)} />}
      {share && session && (
        <Modal title="მოიწვიე მეგობრები" onClose={() => setShare(false)}>
          <p>
            გააზიარე ბმული, ოთხნიშნა კოდი ან QR. მეგობრებმა ბმული თავიანთ
            ტელეფონებში გახსნან.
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
                setShare(false);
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
                    title: "დახატე და გამოიცანი",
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
      {scanner && (
        <Modal title="ოთახის QR-ის სკანირება" onClose={() => setScanner(false)}>
          <QrScanner
            onScan={(code) => {
              setCode(code);
              setView("join");
              setScanned(true);
              setHomeError("");
              setScanner(false);
            }}
          />
        </Modal>
      )}
      {confirmation && (
        <Modal
          title={
            confirmation === "leave"
              ? "გახვალ ოთახიდან?"
              : confirmation === "finish"
                ? "დავასრულოთ თამაში?"
                : confirmation === "change-word"
                  ? "მოვითხოვოთ ახალი სიტყვა?"
                  : "გამოვტოვოთ რაუნდი?"
          }
          onClose={() => setConfirmation(null)}
        >
          <p>
            {confirmation === "leave"
              ? "შენი მოთამაშე ოთახში დარჩება. ამავე ჩანართში დაბრუნებისთვის მოწვევის ბმული და სახელი საკმარისი არ იქნება — უმჯობესია გვერდი უბრალოდ ღია დატოვო."
              : confirmation === "finish"
                ? "ყველას ეჩვენება საბოლოო შედეგები. მიმდინარე ნახატი ქულის გარეშე დასრულდება."
                : confirmation === "change-word"
                  ? `${g?.settings.mode === "teams" ? "შენს გუნდს ჩამოაკლდება" : "შენ დაგაკლდება"} 0,5 ქულა. ნახატი გასუფთავდება და ახალ სიტყვას მიიღებ. ${g?.settings.mode === "teams" && g.phase === "playing" ? "დარჩენილი დრო არ შეიცვლება." : ""} ქულა შეიძლება უარყოფითიც გახდეს.`
                  : "რაუნდი ქულის გარეშე დასრულდება. შემდეგი მხატვარი არჩეული წესით განისაზღვრება."}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setConfirmation(null)}>
              გაუქმება
            </button>
            <button
              className="primary"
              onClick={() => {
                if (confirmation === "leave") leave();
                else act(confirmation);
                setConfirmation(null);
              }}
            >
              {confirmation === "leave"
                ? "გასვლა"
                : confirmation === "finish"
                  ? "დასრულება"
                  : confirmation === "change-word"
                    ? "ახალი სიტყვა · −0,5"
                    : "გამოტოვება"}
            </button>
          </div>
        </Modal>
      )}
      {winner && g && (
        <Modal
          title="გამარჯვებულის დადასტურება"
          onClose={() => setWinner(null)}
        >
          <p>
            <strong>{g.players.find((p) => p.id === winner)?.name}</strong>{" "}
            სწორად გამოიცნო? დადასტურების შემდეგ რაუნდი დასრულდება და ქულა
            დაემატება.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setWinner(null)}>
              გაუქმება
            </button>
            <button
              className="primary"
              disabled={!connected}
              onClick={() => {
                act("winner", { player: winner });
                setWinner(null);
              }}
            >
              <Trophy size={18} />
              დიახ, გამოიცნო
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function GuessFeed({
  game,
  me,
  connected,
  onGuess,
}: {
  game: PublicGame;
  me?: string;
  connected: boolean;
  onGuess: (text: string) => void;
}) {
  const r = game.rounds.at(-1);
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const guesses = r?.guesses || [];
  const typing = !!me && canGuess(game, me);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [guesses.length]);
  useEffect(() => setText(""), [r?.id]);
  if (!r || game.phase === "ready" || (!typing && !guesses.length)) return null;
  const name = (id: string) => game.players.find((p) => p.id === id)?.name;
  return (
    <section className="panel guess-feed" aria-label="ჩაწერილი პასუხები">
      <div className="guess-feed-head">
        <MessageCircle size={16} />
        <strong>ჩაწერილი პასუხები</strong>
        <small>
          {typing
            ? "შორს ხარ? ჩაწერე. ერთად ხართ? უბრალოდ დაიძახე!"
            : "სწორი ჩაწერილი პასუხი თავისით იგებს"}
        </small>
      </div>
      {!!guesses.length && (
        <div className="guess-feed-list" ref={list} aria-live="polite">
          {guesses.map((x) => (
            <div
              key={x.id}
              className={`guess-bubble ${x.correct ? "correct" : x.close ? "close" : ""} ${x.player === me ? "mine" : ""}`}
            >
              <span className="avatar">{name(x.player)?.[0]}</span>
              <span>
                <small>{name(x.player)}</small>
                <strong>
                  {x.correct ? (
                    <>
                      <PartyPopper size={14} /> {x.text} — გამოიცნო!
                    </>
                  ) : (
                    x.text
                  )}
                </strong>
                {x.close && <em>თითქმის! ერთი ასოთი ცდები</em>}
              </span>
            </div>
          ))}
        </div>
      )}
      {typing && (
        <form
          className="guess-feed-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onGuess(text.trim());
            setText("");
          }}
        >
          <input
            value={text}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="send"
            placeholder="რა არის ეს? ჩაწერე…"
            disabled={!connected}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="primary"
            aria-label="პასუხის გაგზავნა"
            onPointerDown={(e) => e.preventDefault()}
            disabled={!connected || !text.trim()}
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </section>
  );
}
function History({ game }: { game: PublicGame }) {
  return (
    <section className="panel history">
      <h2>რაუნდების ისტორია</h2>
      {game.rounds.filter((r) => r.endedAt).length ? (
        game.rounds.map(
          (r, i) =>
            r.endedAt && (
              <div className="history-row" key={r.id}>
                <span className="round-number">{i + 1}</span>
                <div>
                  <strong>{r.word}</strong>
                  <small>
                    ხატავდა: {game.players.find((p) => p.id === r.drawer)?.name}
                  </small>
                </div>
                <span>
                  {r.winner
                    ? game.players.find((p) => p.id === r.winner)?.name
                    : r.reason === "timer"
                      ? "დრო ამოიწურა"
                      : r.reason === "finish"
                        ? "დასრულდა"
                        : "გამოტოვებულია"}
                  {r.winner && <small>+1 ქულა</small>}
                  {!!r.wordChanges && (
                    <small>
                      სიტყვის შეცვლა: −{formatScore(r.wordChanges * 0.5)} (
                      {game.settings.mode === "teams" ? "გუნდს" : "მხატვარს"})
                    </small>
                  )}
                </span>
              </div>
            ),
        )
      ) : (
        <p className="hint">დასრულებული რაუნდები აქ გამოჩნდება.</p>
      )}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

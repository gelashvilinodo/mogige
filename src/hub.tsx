import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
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
  Target,
  Pencil,
  MapPin,
  CaseSensitive,
  VenetianMask,
  Volume2,
  VolumeX,
  Download,
  Shuffle,
  Info,
  ArrowLeft,
  Clock,
  Sparkles,
  UserPlus,
  Gamepad2,
  PartyPopper,
} from "lucide-react";
import QRCode from "qrcode";
import "@fontsource-variable/noto-sans-georgian";
import { QrScanner } from "./QrScanner";
import { useInstall } from "./use-install";
import { storedSession, useHub } from "./use-hub";
import { games, type GameId, type GameInfo, type Session } from "./hub-model";
import "./style.css";
import "./hub.css";
function saved(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);
  return (
    <dialog
      className="hub-dialog"
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="hub-dialog-content">
        <div className="section-heading">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="დახურვა" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
const icons = { axlos: Target, draw: Pencil, city: MapPin, hangman: CaseSensitive, mission: VenetianMask };
function App() {
  const [session, setSession] = useState<Session | null>(storedSession);
  const { room, connected, error, setError, terminal, send } = useHub(session);
  const [theme, setTheme] = useState(() => saved("mogige.theme", "dark")),
    [sound, setSound] = useState(() => saved("mogige.sound", "on") !== "off");
  const [name, setName] = useState(() => saved("mogige.name")),
    [code, setCode] = useState(
      () => new URLSearchParams(location.search).get("room") || "",
    );
  const [view, setView] = useState(() =>
    new URLSearchParams(location.search).has("room") ? "join" : "create",
  );
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [scanner, setScanner] = useState(false),
    [share, setShare] = useState(false),
    [qr, setQr] = useState(""),
    [copied, setCopied] = useState(false),
    [rules, setRules] = useState(false),
    [installHelp, setInstallHelp] = useState(false);
  const [confirm, setConfirm] = useState<
      "return" | "leave" | "guest-back" | null
    >(null),
    [info, setInfo] = useState<GameInfo | null>(null),
    [citySetup, setCitySetup] = useState(false);
  const [categories, setCategories] = useState([
      "ქალაქი",
      "სოფელი",
      "სახელი",
      "ცხოველი",
      "მცენარე",
    ]),
    [seconds, setSeconds] = useState(0);
  const [phase, setPhase] = useState(""),
    [frameReady, setFrameReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const { installed, install } = useInstall();
  // The socket state clears in an effect, one render after leaving. Never
  // render the old game's iframe after its session has already been removed.
  const active = session ? room?.active : undefined,
    selected = games.find((g) => g.id === active?.game),
    host = room?.host === session?.id;
  const invite = session ? `${location.origin}/?room=${session.code}` : "";
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("mogige.theme", theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#121820" : "#f4f6f8");
    frame.current?.contentWindow?.postMessage(
      { type: "mogige-theme", theme },
      location.origin,
    );
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("mogige.sound", sound ? "on" : "off");
  }, [sound]);
  useEffect(() => {
    const update = () => {
      const vv = window.visualViewport;
      document.documentElement.toggleAttribute(
        "data-keyboard-open",
        !!vv && innerHeight - vv.height > 100,
      );
      document.documentElement.style.setProperty(
        "--hub-vh",
        `${vv?.height || innerHeight}px`,
      );
    };
    let raf = 0,
      settle = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      raf = requestAnimationFrame(update);
      settle = window.setTimeout(update, 180);
    };
    document.documentElement.classList.add("mogige-shell");
    update();
    window.addEventListener("resize", schedule);
    visualViewport?.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      window.removeEventListener("resize", schedule);
      visualViewport?.removeEventListener("resize", schedule);
      document.documentElement.classList.remove("mogige-shell");
    };
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-hub-playing", !!active);
    setFrameReady(false);
    setPhase("");
    setBusy(false);
    setConfirm(null);
    setCitySetup(false);
    return () => {
      document.documentElement.removeAttribute("data-hub-playing");
    };
  }, [active?.run]);
  useEffect(() => {
    setBusy(false);
  }, [room, error, connected]);
  useEffect(() => {
    if (!terminal) return;
    setNotice(error);
    sessionStorage.removeItem("mogige.session");
    setSession(null);
    history.replaceState(null, "", "/");
  }, [terminal]);
  useEffect(() => {
    const message = (e: MessageEvent) => {
      if (
        e.origin !== location.origin ||
        e.source !== frame.current?.contentWindow
      )
        return;
      if (e.data?.type === "mogige-loaded") {
        setFrameReady(true);
        frame.current?.contentWindow?.postMessage(
          { type: "mogige-theme", theme },
          location.origin,
        );
      }
      if (e.data?.type === "mogige-leave") setConfirm("leave");
      if (e.data?.type === "mogige-phase") setPhase(e.data.phase || "");
    };
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, [theme]);
  useEffect(() => {
    if (!share || !invite) return;
    let live = true;
    setQr("");
    setCopied(false);
    void QRCode.toDataURL(invite, {
      width: 260,
      margin: 2,
      color: { dark: "#121820", light: "#ffffff" },
    })
      .then((value) => {
        if (live) setQr(value);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [share, invite]);
  function act(data: Record<string, unknown>) {
    setError("");
    if (!connected || !send(data)) {
      setError("დაელოდე კავშირის აღდგენას");
      return;
    }
    setBusy(true);
  }
  async function enter(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      if (!name.trim()) throw Error("ჯერ შენი სახელი გვითხარი");
      if (view === "join" && !/^\d{4}$/.test(code))
        throw Error("ჩაწერე ოთახის ოთხნიშნა კოდი");
      const response = await fetch(
        view === "create" ? "/api/hub/create" : `/api/hub/rooms/${code}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        },
      );
      const data = (await response.json()) as Session & { error?: string };
      if (!response.ok) throw Error(data.error || "ოთახში შესვლა ვერ მოხერხდა");
      sessionStorage.setItem("mogige.session", JSON.stringify(data));
      localStorage.setItem("mogige.name", name.trim());
      setSession(data);
      history.replaceState(null, "", `/?room=${data.code}`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "კავშირი ვერ დამყარდა");
    } finally {
      setBusy(false);
    }
  }
  function leave() {
    send({ type: "leave" });
    sessionStorage.removeItem("mogige.session");
    setSession(null);
    setConfirm(null);
    setCode("");
    setView("create");
    setNotice("");
    history.replaceState(null, "", "/");
  }
  function choose(game: GameId) {
    if (game === "city") setCitySetup(true);
    else act({ type: "choose", game });
  }
  async function shareLink() {
    try {
      if (navigator.share)
        await navigator.share({
          title: "მოგიგე — შემოგვიერთდი",
          text: `ოთახის კოდი: ${session?.code}`,
          url: invite,
        });
      else {
        await navigator.clipboard.writeText(invite);
        setCopied(true);
      }
    } catch {}
  }
  return (
    <>
      <header className="hub-header">
        <div className="hub-header-inner">
          <a
            className="hub-brand"
            href="/"
            onClick={(e) => {
              if (session) {
                e.preventDefault();
                setConfirm("leave");
              }
            }}
          >
            <img
              src={
                theme === "light"
                  ? "/icons/day-logo.svg"
                  : "/icons/night-logo.svg"
              }
              alt=""
            />
            <span>
              მოგიგე<small>აბა, კიდევ ერთი ხელი!</small>
            </span>
          </a>
          <div className="hub-actions">
            {session && (
              <span
                className={`hub-connection ${connected ? "online" : ""}`}
                title={
                  connected
                    ? "კავშირი დამყარებულია"
                    : "კავშირი აღდგენის პროცესშია"
                }
              >
                {connected ? <Wifi size={17} /> : <WifiOff size={17} />}
              </span>
            )}
            <button
              className="icon-button"
              aria-label="თამაშის წესები"
              onClick={() =>
                active
                  ? frame.current?.contentWindow?.postMessage(
                      { type: "mogige-rules" },
                      location.origin,
                    )
                  : setRules(true)
              }
            >
              <BookOpen size={19} />
            </button>
            <button
              className="icon-button sound-toggle"
              aria-label={sound ? "ხმების გამორთვა" : "ხმების ჩართვა"}
              onClick={() => setSound(!sound)}
            >
              {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
            <button
              className="icon-button"
              aria-label={theme === "dark" ? "დღის რეჟიმი" : "ღამის რეჟიმი"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            {session && (
              <button
                className="icon-button"
                aria-label="ოთახიდან გასვლა"
                onClick={() => setConfirm("leave")}
              >
                <LogOut size={19} />
              </button>
            )}
          </div>
        </div>
      </header>
      {active && selected ? (
        <>
          <div className="hub-gamebar">
            <span>
              <button
                className="secondary small-button hub-back"
                aria-label={host ? "თამაშების სიაში დაბრუნება" : "უკან"}
                disabled={host && (!connected || busy)}
                onClick={() => setConfirm(host ? "return" : "guest-back")}
              >
                <ArrowLeft size={16} />
                <span className="wide-label">ოთახი</span>
              </button>
              <span className="hub-gamebar-title">
                <strong>{selected.name}</strong>
                <small>ოთახი {room?.code}</small>
              </span>
              <button
                className="icon-button hub-info-button"
                aria-label={`${selected.name} — როგორ ვითამაშოთ`}
                onClick={() => setInfo(selected)}
              >
                <Info size={16} />
              </button>
            </span>
            <div>
              <button
                className="secondary small-button"
                aria-label="მეგობრების მოწვევა"
                onClick={() => setShare(true)}
              >
                <Share2 size={15} />
                <span className="wide-label">მოწვევა</span>
              </button>
              {host ? (
                <button
                  className="secondary small-button"
                  disabled={!connected || busy}
                  onClick={() => setConfirm("return")}
                >
                  <Shuffle size={15} />
                  <span>სხვა თამაში</span>
                </button>
              ) : (
                <small className="hub-wait">
                  თამაშს მასპინძელი ცვლის
                </small>
              )}
            </div>
          </div>
          <div className="hub-game-frame">
            {!frameReady && (
              <div className="hub-frame-loading">
                <span className="spinner" />
                თამაში იხსნება…
              </div>
            )}
            <iframe
              ref={frame}
              key={active.run}
              title={selected.name}
              src={`/play/${active.game}?room=${session!.code}&run=${active.run}`}
              allow="autoplay; fullscreen"
            />
          </div>
          {error && (
            <div className="hub-floating-error" role="alert">
              {error}
            </div>
          )}
        </>
      ) : (
        <main className="hub-main">
          {!session ? (
            <div className="hub-welcome">
              <section className="hub-hero">
                <div className="hub-hero-brand">
                  <img
                    className="hub-party-symbol"
                    src={
                      theme === "light"
                        ? "/icons/day-logo.svg"
                        : "/icons/night-logo.svg"
                    }
                    width="112"
                    height="85"
                    alt="სამი მოთამაშის გამარჯვების სიმბოლო"
                  />
                  <span className="hub-kicker">
                    მეგობრები · ერთი ოთახი · ბევრი თამაში
                  </span>
                </div>
                <h1>
                  <span>დღეს ვინ ვის</span>
                  <em>მოუგებს?</em>
                </h1>
                <p>ერთი ოთახი შექმენი და საღამო თქვენია.</p>
                <div className="hub-facts" aria-label="მოთამაშეები და რეჟიმები">
                  <span>2–30 მოთამაშისთვის</span>
                  <span>ინდივიდუალურად ან გუნდურად</span>
                </div>
              </section>
              <section className="panel hub-entry">
                <div className="entry-tabs">
                  <button
                    className={view === "create" ? "active" : ""}
                    onClick={() => setView("create")}
                  >
                    <Plus size={17} />
                    შექმენი ოთახი
                  </button>
                  <button
                    className={view === "join" ? "active" : ""}
                    onClick={() => setView("join")}
                  >
                    <Hash size={17} />
                    შემოდი
                  </button>
                </div>
                <h2>{view === "create" ? "ვიწყებთ?" : "შეუერთდი მეგობრებს"}</h2>
                <p className="hint">
                  {view === "create"
                    ? "მეგობრები მოიწვიე, თამაში ოთახში აირჩიეთ."
                    : "ჩაწერე კოდი ან დაასკანერე ოთახის QR."}
                </p>
                <form onSubmit={enter}>
                  <label>
                    შენი სახელი
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={40}
                      autoComplete="nickname"
                      placeholder="როგორ მოგმართოთ?"
                      required
                    />
                  </label>
                  {view === "join" && (
                    <label>
                      ოთახის კოდი
                      <input
                        value={code}
                        onChange={(e) =>
                          setCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                        }
                        inputMode="numeric"
                        pattern="[0-9]{4}"
                        maxLength={4}
                        placeholder="ოთხი ციფრი"
                        required
                      />
                    </label>
                  )}
                  {notice && (
                    <p className="error" role="alert">
                      {notice}
                    </p>
                  )}
                  <button className="primary full" disabled={busy}>
                    {busy ? (
                      <span className="spinner" />
                    ) : view === "create" ? (
                      <Plus size={19} />
                    ) : (
                      <Users size={19} />
                    )}{" "}
                    {view === "create" ? "ოთახის შექმნა" : "ოთახში შესვლა"}
                  </button>
                </form>
                <button
                  className="secondary full hub-scan"
                  onClick={() => setScanner(true)}
                >
                  <Camera size={19} />
                  QR-ის დასკანერება
                </button>
                {!installed && (
                  <button
                    className="hub-install"
                    onClick={async () => {
                      if (!(await install())) setInstallHelp(true);
                    }}
                  >
                    <Download size={15} />
                    ტელეფონზე დაყენება
                  </button>
                )}
              </section>
            </div>
          ) : !room ? (
            <section className="panel hub-loading">
              <span className="spinner" />
              <h2>ოთახს ვუკავშირდებით…</h2>
              {error && <p className="error">{error}</p>}
              <button className="secondary" onClick={leave}>
                მთავარზე დაბრუნება
              </button>
            </section>
          ) : (
            <>
              <section className="hub-room-heading">
                <div>
                  <span className="hub-kicker">
                    <PartyPopper size={14} /> ოთახი მზადაა
                  </span>
                  <h1>
                    {room.players.length < 2
                      ? "ჯერ მარტო ხარ — მოიწვიე ხალხი!"
                      : "ხალხი შეიკრიბა. ვიწყებთ?"}
                  </h1>
                  <ol className="hub-steps" aria-label="როგორ დავიწყოთ">
                    <li className={room.players.length >= 2 ? "done" : "now"}>
                      <span>{room.players.length >= 2 ? <Check size={13} /> : 1}</span>
                      მოიწვიე მეგობრები
                    </li>
                    <li className={room.players.length >= 2 ? "now" : ""}>
                      <span>2</span>
                      {host ? "აირჩიე თამაში" : "მასპინძელი ირჩევს თამაშს"}
                    </li>
                    <li>
                      <span>3</span>
                      ითამაშეთ, მერე — შემდეგი!
                    </li>
                  </ol>
                </div>
                <button
                  className="hub-room-code"
                  onClick={() => setShare(true)}
                  aria-label="ოთახის მოწვევის გახსნა"
                >
                  <span>ოთახის კოდი</span>
                  <strong>{room.code}</strong>
                  <small>
                    <Share2 size={13} /> მოიწვიე
                  </small>
                </button>
              </section>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="hub-room-grid">
                <section className="hub-games">
                  <div className="section-heading">
                    <h2>
                      {host ? (
                        <>
                          <Gamepad2 size={19} /> რას ვთამაშობთ?
                        </>
                      ) : (
                        <>
                          <span className="hub-waiting-dots" aria-hidden>
                            <i />
                            <i />
                            <i />
                          </span>
                          {room.players.find((p) => p.id === room.host)?.name ||
                            "მასპინძელი"}{" "}
                          ირჩევს თამაშს
                        </>
                      )}
                    </h2>
                    <span className="count">{games.length} თამაში</span>
                  </div>
                  {!host && (
                    <p className="hint hub-room-hint hub-guest-hint">
                      სანამ ელოდები, დააჭირე <Info size={13} /> ღილაკს და
                      გაიგე, როგორ თამაშობენ.
                    </p>
                  )}
                  {games.map((g, index) => {
                    const Icon = icons[g.id],
                      enough = room.players.length >= g.minimum,
                      missing = g.minimum - room.players.length;
                    return (
                      <article
                        className={`hub-game-card game-${g.id} ${host && enough ? "pickable" : ""}`}
                        key={g.id}
                        style={{ animationDelay: `${index * 80}ms` }}
                      >
                        <button
                          className="hub-game-main"
                          disabled={!host || !connected || busy || !enough}
                          onClick={() => choose(g.id)}
                          aria-label={host ? `${g.name} — არჩევა` : g.name}
                        >
                          <span className="hub-game-icon">
                            <Icon size={27} />
                          </span>
                          <span className="hub-game-description">
                            <small>{g.tag}</small>
                            <strong>{g.name}</strong>
                            <span>{g.description}</span>
                            <span className="hub-game-chips">
                              <span>
                                <Users size={12} /> {g.minimum}+
                              </span>
                              <span>
                                <Clock size={12} /> {g.duration}
                              </span>
                            </span>
                          </span>
                          <span
                            className={`hub-game-min ${enough ? "ready" : ""}`}
                          >
                            {!enough ? (
                              <>
                                <UserPlus size={14} />
                                კიდევ {missing}
                              </>
                            ) : host ? (
                              <>
                                <Sparkles size={14} />
                                ვითამაშოთ
                              </>
                            ) : (
                              "მზადაა"
                            )}
                          </span>
                        </button>
                        <button
                          className="icon-button hub-info-button"
                          aria-label={`${g.name} — რა თამაშია?`}
                          onClick={() => setInfo(g)}
                        >
                          <Info size={18} />
                        </button>
                      </article>
                    );
                  })}
                  <p className="hint hub-room-hint">
                    თამაშის შეცვლისას ოთახი, კოდი და მოთამაშეები ადგილზე
                    რჩება — უბრალოდ შემდეგს ირჩევთ.
                  </p>
                </section>
                <aside>
                  <section className="panel hub-roster">
                    <div className="section-heading">
                      <h2>ჩვენი გუნდი</h2>
                      <span className="count">{room.players.length}/30</span>
                    </div>
                    {room.players.map((p, i) => (
                      <div className="hub-player" key={p.id}>
                        <span className={`avatar tone-${i % 4}`}>
                          {p.name[0]}
                        </span>
                        <span>
                          <strong>
                            {p.name}
                            {p.id === session.id && <small> (შენ)</small>}
                          </strong>
                          <small>
                            {p.id === room.host
                              ? "მასპინძელი"
                              : p.online
                                ? "ოთახშია"
                                : "კავშირი გათიშულია"}
                          </small>
                        </span>
                        {p.id === room.host ? (
                          <Trophy size={16} />
                        ) : (
                          host && (
                            <button
                              className="icon-button"
                              aria-label={`${p.name} — ოთახიდან წაშლა`}
                              disabled={!connected || busy}
                              onClick={() =>
                                act({ type: "remove", player: p.id })
                              }
                            >
                              <X size={16} />
                            </button>
                          )
                        )}
                      </div>
                    ))}
                    <button
                      className="primary full"
                      onClick={() => setShare(true)}
                    >
                      <Share2 size={18} />
                      მეგობრების მოწვევა
                    </button>
                  </section>
                  {!!room.played.length && (
                    <section className="panel hub-played">
                      <h3>უკვე ვითამაშეთ</h3>
                      {room.played
                        .slice(-5)
                        .reverse()
                        .map((match, i) => (
                          <p key={`${match.endedAt}:${i}`}>
                            <Check size={14} />
                            {games.find((g) => g.id === match.game)?.name}
                          </p>
                        ))}
                    </section>
                  )}
                </aside>
              </div>
            </>
          )}
          <footer className="hub-footer">
            <span>მოგიგე · აბა, კიდევ ერთი ხელი!</span>
            <button onClick={() => setRules(true)}>როგორ ვითამაშოთ?</button>
          </footer>
        </main>
      )}
      {scanner && (
        <Modal title="დაასკანერე ოთახის QR" close={() => setScanner(false)}>
          <QrScanner
            onScan={(value) => {
              setCode(value);
              setView("join");
              setScanner(false);
              setNotice("");
            }}
          />
        </Modal>
      )}
      {share && (
        <Modal title="შემოგვიერთდით!" close={() => setShare(false)}>
          <div className="hub-invite">
            {qr ? (
              <img src={qr} alt={`ოთახი ${session?.code} — მოწვევის QR`} />
            ) : (
              <span className="spinner" />
            )}
            <span>ოთახის კოდი</span>
            <strong>{session?.code}</strong>
            <p>მეგობრებმა „მოგიგეზე“ გახსნან „დასკანერება“, ან კოდი ჩაწერონ.</p>
          </div>
          <button className="primary full" onClick={() => void shareLink()}>
            <Share2 size={18} />
            მოწვევის გაზიარება
          </button>
          <button
            className="secondary full hub-scan"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(invite);
                setCopied(true);
              } catch {
                setError("ბმულის კოპირება ვერ მოხერხდა");
              }
            }}
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}{" "}
            {copied ? "ბმული დაკოპირებულია" : "ბმულის კოპირება"}
          </button>
        </Modal>
      )}
      {confirm && (
        <Modal
          title={
            confirm === "leave"
              ? "მიდიხარ უკვე?"
              : confirm === "guest-back"
                ? "თამაშს მასპინძელი ცვლის"
                : "სხვა თამაში ავირჩიოთ?"
          }
          close={() => setConfirm(null)}
        >
          <p>
            {confirm === "leave"
              ? "ოთახიდან გახვალ. დასაბრუნებლად ისევ კოდი ან მოწვევის ბმული დაგჭირდება."
              : confirm === "guest-back"
                ? "ამ თამაშს ყველა ერთად თამაშობთ, ამიტომ თამაშების სიაში დაბრუნება მასპინძლის ხელშია. შეგიძლია დარჩე, ან საერთოდ გახვიდე ოთახიდან."
                : phase === "finished"
                  ? "ყველა ერთად დაბრუნდებით ოთახში და შემდეგ თამაშს აირჩევთ. კოდი იგივე რჩება."
                  : "მიმდინარე თამაში ყველასთვის დასრულდება და ოთახში დაბრუნდებით. კოდი და სახელები იგივე რჩება."}
          </p>
          <div className="hub-modal-actions">
            <button className="secondary" onClick={() => setConfirm(null)}>
              {confirm === "return" ? "ვაგრძელებთ" : "დავრჩები"}
            </button>
            <button
              className={confirm === "return" ? "primary" : "secondary hub-danger"}
              disabled={busy}
              onClick={() => {
                if (confirm === "return")
                  act({ type: "return", run: active?.run });
                else leave();
              }}
            >
              {confirm === "return" ? (
                <>
                  <Shuffle size={17} /> თამაშების სია
                </>
              ) : (
                <>
                  <LogOut size={17} /> ოთახიდან გასვლა
                </>
              )}
            </button>
          </div>
        </Modal>
      )}
      {info && (
        <Modal title={info.name} close={() => setInfo(null)}>
          <div className={`hub-game-info game-${info.id}`}>
            <div className="hub-game-info-head">
              <span className="hub-game-icon">
                {(() => {
                  const Icon = icons[info.id];
                  return <Icon size={27} />;
                })()}
              </span>
              <p>{info.pitch}</p>
            </div>
            <div className="hub-game-chips">
              <span>
                <Users size={12} /> მინიმუმ {info.minimum} მოთამაშე
              </span>
              <span>
                <Clock size={12} /> {info.duration}
              </span>
              <span>{info.tag}</span>
            </div>
            <ol className="hub-info-steps">
              {info.steps.map((step, i) => (
                <li key={i} style={{ animationDelay: `${i * 70}ms` }}>
                  <span>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            {info.tip && (
              <p className="hub-info-tip">
                <Sparkles size={15} /> {info.tip}
              </p>
            )}
          </div>
          {host && !active && room && (
            <button
              className="primary full"
              disabled={
                !connected || busy || room.players.length < info.minimum
              }
              onClick={() => {
                const id = info.id;
                setInfo(null);
                choose(id);
              }}
            >
              <Sparkles size={18} />
              {room.players.length < info.minimum
                ? `საჭიროა კიდევ ${info.minimum - room.players.length} მოთამაშე`
                : "ვითამაშოთ ეს!"}
            </button>
          )}
        </Modal>
      )}
      {citySetup && (
        <Modal title="ქალაქობანას წესები" close={() => setCitySetup(false)}>
          <p className="hint">აირჩიე კატეგორიები და რაუნდის დრო.</p>
          <div className="hub-categories">
            {categories.map((c, i) => (
              <label key={i}>
                კატეგორია {i + 1}
                <div>
                  <input
                    value={c}
                    maxLength={80}
                    onChange={(e) =>
                      setCategories(
                        categories.map((v, n) =>
                          n === i ? e.target.value : v,
                        ),
                      )
                    }
                  />
                  <button
                    className="icon-button"
                    aria-label={`კატეგორია ${i + 1} — წაშლა`}
                    disabled={categories.length <= 1}
                    onClick={() =>
                      setCategories(categories.filter((_, n) => n !== i))
                    }
                  >
                    <X size={17} />
                  </button>
                </div>
              </label>
            ))}
          </div>
          <button
            className="secondary full"
            disabled={categories.length >= 12}
            onClick={() => setCategories([...categories, ""])}
          >
            <Plus size={17} />
            კატეგორიის დამატება
          </button>
          <label className="hub-timer">
            რაუნდის დრო
            <select
              value={seconds}
              onChange={(e) => setSeconds(Number(e.target.value))}
            >
              {[0, 30, 60, 90].map((n) => (
                <option value={n} key={n}>
                  {n ? `${n} წამი` : "ტაიმერის გარეშე"}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <button
            className="primary full"
            disabled={busy || categories.some((c) => !c.trim())}
            onClick={() =>
              act({
                type: "choose",
                game: "city",
                categories,
                timerSeconds: seconds,
              })
            }
          >
            ქალაქობანას გახსნა
          </button>
        </Modal>
      )}
      {rules && (
        <Modal title="როგორ ვთამაშობთ?" close={() => setRules(false)}>
          <div className="hub-rules">
            <ol className="hub-info-steps">
              <li>
                <span>1</span>
                <div>
                  <strong>შექმენი ოთახი.</strong> ჩაწერე სახელი — ოთახს
                  ოთხნიშნა კოდი მიენიჭება.
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>მოიწვიე მეგობრები.</strong> გაუგზავნე ბმული, უთხარი
                  კოდი ან დაასკანერებინე QR.
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>აირჩიეთ თამაში.</strong> მასპინძელი ირჩევს, ყველა
                  ერთად გადადის. ყოველ თამაშს აქვს <Info size={13} /> ღილაკი —
                  იქ წერია, როგორ თამაშობენ.
                </div>
              </li>
              <li>
                <span>4</span>
                <div>
                  <strong>კიდევ ერთი ხელი?</strong> მასპინძელი აჭერს „სხვა
                  თამაშს“ და ყველა იმავე ოთახში ბრუნდება — ახალი კოდი არ
                  გჭირდებათ.
                </div>
              </li>
            </ol>
            <p className="hint">
              კამერა მხოლოდ QR-ის სკანირებისას ირთვება. გამარჯვების ხმა
              მხოლოდ გამარჯვებულთან ისმის — თუ გაბეზრდა, ხმის ღილაკით გამორთე.
            </p>
          </div>
        </Modal>
      )}
      {installHelp && (
        <Modal
          title="მოგიგე შენს ტელეფონზე"
          close={() => setInstallHelp(false)}
        >
          <p>
            <strong>iPhone:</strong> გახსენი Safari-ში, დააჭირე გაზიარებას და
            აირჩიე „Add to Home Screen“.
          </p>
          <p>
            <strong>Android:</strong> ბრაუზერის მენიუში აირჩიე „Install app“ ან
            „Add to Home screen“.
          </p>
          <p className="hint">
            დაყენებული ვებაპიდან QR-ის სკანირებაც შეგიძლია — ბრაუზერში გადასვლა
            საჭირო არ არის.
          </p>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

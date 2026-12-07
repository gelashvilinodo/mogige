import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  X,
  Play,
  Trophy,
  Flag,
  Clock,
  RotateCcw,
  Shuffle,
  Check,
  Eye,
  EyeOff,
  AlertTriangle,
  Send,
  Users,
  Sparkles,
  Crown,
  Lightbulb,
  ChevronDown,
} from "lucide-react";
import "@fontsource-variable/noto-sans-georgian";
import "../draw/style.css";
import "./style.css";
import {
  alphabet,
  maxMisses,
  minimumPlayers,
  nextChooser,
  totalMisses,
  turnOrder,
  normalizeWord,
  score,
  turnOptions,
  validWord,
  validChoice,
  band,
  lengthLabel,
  difficulties,
  type Difficulty,
  type Game,
  type Round,
} from "./game";
import { readSession, useRoom } from "./use-room";
import { wordsFor } from "./words";
import { PartyCelebration, buzzSound, successSound } from "../../victory";
import { useEmbedded, leaveSharedRoom } from "../../embedded";
function saved(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function randomSuggestions(level: Difficulty, count = 4) {
  const pool = wordsFor(level),
    out: string[] = [];
  while (out.length < count && pool.length)
    out.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  return out;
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
    el.showModal();
    return () => el.close();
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
          ერთი მოთამაშე ჩაიფიქრებს ერთ სიტყვას — შემოთავაზებულს ან საკუთარს
          (ჰარის გარეშე, მინიმუმ 6 ასო). რაც უფრო რთულია დონე, მით უფრო
          გრძელია სიტყვა: მარტივი 6–7 ასო, საშუალო 8–9, რთული 10+.
          დანარჩენები ცდილობენ მის გამოცნობას. საჭიროა მინიმუმ {minimumPlayers}{" "}
          მოთამაშე.
        </p>
        <h3>ასოები რიგრიგობით</h3>
        <p>
          ყველა ხედავს ქართულ ანბანს. შენს ჯერზე აირჩიე ერთი ასო. თუ ის
          სიტყვაშია, ყველა ადგილას გამოჩნდება. უკვე ნათქვამი ასო ფერმკრთალდება.
          <strong>სწორი ასოს შემდეგ ისევ შენ აგრძელებ</strong> — ჯერი
          შემდეგ მოთამაშეზე მხოლოდ არასწორ ასოზე გადადის. რიგითობა ყოველ
          რაუნდში იცვლება, ასე რომ პირველობა ყველას ერგება.
        </p>
        <h3>საერთო ნახატი</h3>
        <p>
          ნახატი ერთია ყველასთვის — ორი ხაზი და თოკი უკვე დახატულია. ვისაც არ
          უნდა შეეშალოს, ემატება: თავი, ტანი, ერთი ხელი, მეორე ხელი, ერთი ფეხი,
          მეორე ფეხი. ყველას ერთად <strong>7 შეცდომის</strong> უფლება გაქვთ:
          მე-7-ზე ტანი ჩამოვარდება, თავი თოკზე რჩება და ყველა წააგებს.
        </p>
        <h3>მთლიანი სიტყვა</h3>
        <p>
          მთლიანი სიტყვის ჩაწერა ნებისმიერ დროს შეგიძლია, შენი ჯერის გარეშეც.
          სწორია — იგებ. <strong>არასწორია — მაშინვე გადიხარ რაუნდიდან.</strong>
        </p>
        <h3>ქულები</h3>
        <p>
          ვინც ბოლო ასოს გახსნის ან მთლიან სიტყვას სწორად ჩაწერს, იღებს 1
          ქულას და შემდეგ სიტყვას თვითონ ჩაიფიქრებს. თუ ნახატი დასრულდა, ქულა
          მომფიქრებელს ერგება და შემდეგ სიტყვასაც ისევ ის ჩაიფიქრებს.
        </p>
        <h3>დრო და კავშირი</h3>
        <p>
          მასპინძელს შეუძლია ჯერის ტაიმერის ჩართვა (15 ან 30 წამი). დრო თუ
          ამოიწურა, ჯერი უბრალოდ გადადის — შეცდომად არ ითვლება. გათიშული
          მოთამაშის ჯერი 15 წამში ავტომატურად გადადის. თამაშს მასპინძელი
          ნებისმიერ დროს ასრულებს.
        </p>
      </div>
    </Modal>
  );
}
/** Two lines and a rope are always there; the figure grows with each miss. */
function Gallows({
  misses,
  hanged,
  label,
}: {
  misses: number;
  hanged?: boolean;
  label?: string;
}) {
  const show = (n: number) => (misses >= n ? "on" : "");
  return (
    <svg
      className={`gallows ${hanged ? "hanged" : misses >= 2 ? "swinging" : ""}`}
      viewBox="0 0 140 150"
      role="img"
      aria-label={
        label ??
        (hanged
          ? "ჩამოხრჩობილია"
          : `${misses} შეცდომა ${maxMisses}-დან`)
      }
    >
      <path className="frame" d="M22 144V10M22 10h66" />
      {/* The whole figure swings from the beam once it has a body; when
          hanged, only the rope and head keep swaying while the body lies. */}
      <g className="swing">
        <g className="head-group">
          <path className="rope" d="M88 10v20" />
          <circle className={`part head ${show(1)}`} cx="88" cy="42" r="12" />
          {hanged && (
            <path className="eyes" d="M81 38l5 5m0-5-5 5M90 38l5 5m0-5-5 5" />
          )}
        </g>
        <g className="body-group">
          <path className={`part ${show(2)}`} d="M88 54v38" pathLength={1} />
          <path className={`part ${show(3)}`} d="M88 63 70 80" pathLength={1} />
          <path className={`part ${show(4)}`} d="M88 63l18 17" pathLength={1} />
          <path className={`part ${show(5)}`} d="M88 92 73 118" pathLength={1} />
          <path className={`part ${show(6)}`} d="M88 92l15 26" pathLength={1} />
        </g>
      </g>
    </svg>
  );
}
function WordSlots({ round, mine }: { round: Round; mine?: boolean }) {
  const chars = round.word && mine ? [...round.word] : round.mask;
  return (
    <div
      className="word-slots"
      style={{ "--n": chars.length } as React.CSSProperties}
      aria-label={
        round.mask.every((c) => c !== null)
          ? `სიტყვა: ${round.mask.join("")}`
          : `${round.mask.length} ასოიანი სიტყვა`
      }
    >
      {chars.map((c, i) => {
        const open = round.mask[i] !== null;
        return (
          <span
            key={i}
            className={`slot ${open ? "open" : ""} ${mine && !open ? "secret" : ""}`}
          >
            {c ?? ""}
          </span>
        );
      })}
    </div>
  );
}
function Keyboard({
  round,
  enabled,
  onPick,
}: {
  round: Round;
  enabled: boolean;
  onPick: (l: string) => void;
}) {
  return (
    <div className={`alphabet ${enabled ? "active" : ""}`}>
      {alphabet.map((l) => {
        const used = round.letters.includes(l),
          hit = used && round.mask.includes(l);
        return (
          <button
            key={l}
            className={`key ${used ? (hit ? "used hit" : "used miss") : ""}`}
            disabled={!enabled || used}
            aria-label={`ასო ${l}${used ? (hit ? " — არის სიტყვაში" : " — არ არის სიტყვაში") : ""}`}
            onClick={() => onPick(l)}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}
function SolveForm({
  connected,
  onSolve,
}: {
  connected: boolean;
  onSolve: (w: string) => void;
}) {
  const [text, setText] = useState("");
  const clean = normalizeWord(text),
    ok = validWord(clean);
  return (
    <form
      className="solve-form panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        onSolve(clean);
        setText("");
      }}
    >
      <label htmlFor="solve">იცი მთლიანი სიტყვა?</label>
      <div className="solve-warning" role="note">
        <AlertTriangle size={17} />
        <span>
          <strong>ფრთხილად:</strong> არასწორ სიტყვაზე მაშინვე ეთიშები ამ
          რაუნდს. ჩაწერე, მხოლოდ თუ დარწმუნებული ხარ!
        </span>
      </div>
      <div className="solve-row">
        <input
          id="solve"
          value={text}
          maxLength={30}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ჩაწერე მთლიანი სიტყვა"
          onChange={(e) => setText(e.target.value.replace(/\s/g, ""))}
        />
        <button className="primary" disabled={!connected || !ok}>
          <Send size={18} />
          <span>ვცდი</span>
        </button>
      </div>
    </form>
  );
}
function ChooseWord({
  connected,
  settings,
  onChoose,
}: {
  connected: boolean;
  settings: Game["settings"];
  onChoose: (w: string) => void;
}) {
  const level = settings.difficulty ?? "medium";
  const [ideas, setIdeas] = useState(() => randomSuggestions(level));
  const [text, setText] = useState(""),
    [hidden, setHidden] = useState(false);
  const clean = normalizeWord(text),
    ok = validChoice(clean, settings),
    tooShort = validWord(clean) && clean.length < band(settings).min,
    tooLong = validWord(clean) && clean.length > band(settings).max;
  return (
    <section className="panel choose-panel">
      <span className="aside-icon">
        <Lightbulb size={26} />
      </span>
      <h2>შენ ჩაიფიქრებ სიტყვას</h2>
      <p>
        აირჩიე შემოთავაზებული ან ჩაწერე საკუთარი — მხოლოდ ერთი სიტყვა. სხვები
        მას ვერ დაინახავენ.
      </p>
      <div className="suggestions">
        {ideas.map((w) => (
          <button
            key={w}
            type="button"
            className={`suggestion ${clean === w ? "selected" : ""}`}
            onClick={() => setText(w)}
          >
            {w}
          </button>
        ))}
        <button
          type="button"
          className="secondary small-button"
          onClick={() => setIdeas(randomSuggestions(level))}
        >
          <Shuffle size={15} />
          სხვები
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onChoose(clean);
        }}
      >
        <label>
          ან ჩაწერე შენი სიტყვა
          <div className="secret-input">
            <input
              type={hidden ? "password" : "text"}
              value={text}
              maxLength={30}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="მაგალითად: ზღარბი"
              onChange={(e) => setText(e.target.value.replace(/\s/g, ""))}
            />
            <button
              type="button"
              className="icon-button"
              aria-label={hidden ? "სიტყვის ჩვენება" : "სიტყვის დამალვა"}
              onClick={() => setHidden(!hidden)}
            >
              {hidden ? <Eye size={19} /> : <EyeOff size={19} />}
            </button>
          </div>
          <span className="hint">
            {tooShort
              ? `ცოტა მოკლეა — საჭიროა ${lengthLabel(settings)}.`
              : tooLong
                ? `ძალიან გრძელია — საჭიროა ${lengthLabel(settings)}.`
                : `ერთი სიტყვა ქართული ასოებით · ${difficulties[level].name}: ${lengthLabel(settings)}.`}
          </span>
        </label>
        <button className="primary full" disabled={!connected || !ok}>
          <Play size={19} />
          ეს სიტყვა — დავიწყოთ!
        </button>
      </form>
    </section>
  );
}
function moveText(g: Game, m: Round["moves"][number]) {
  const name = g.players.find((p) => p.id === m.player)?.name || "?";
  if (m.skipped) return `${name} — ჯერი გამოტოვა`;
  if (m.word)
    return m.hit
      ? `${name} — „${m.word}“ — სწორია!`
      : `${name} — „${m.word}“ — არასწორია, გავიდა`;
  return `${name} — ${m.letter} ${m.hit ? "✓" : "✗"}`;
}
function App() {
  const [session] = useState(readSession);
  const [theme, setTheme] = useState(() => saved("mogige.theme", "dark")),
    [rules, setRules] = useState(false),
    [confirm, setConfirm] = useState<"finish" | null>(null),
    [now, setNow] = useState(Date.now());
  const { game: g, connected, error, setError, send, offset, terminal } =
    useRoom(session);
  const me = session?.id;
  const host = g?.host === me,
    r = g?.rounds.at(-1);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    setConfirm(null);
    window.scrollTo({ top: 0 });
  }, [g?.phase, r?.id]);
  // A chime for a right letter or word, a buzz for a wrong one — on every
  // phone. Moves already there on (re)connect stay quiet. The winning move
  // is left to the fanfare, which only the winner's phone plays.
  const heard = useRef<{ round?: string; moves: number }>({ moves: -1 });
  useEffect(() => {
    if (!r) return;
    const before = heard.current;
    heard.current = { round: r.id, moves: r.moves.length };
    if (before.round !== r.id || before.moves < 0) return;
    const fresh = r.moves.slice(before.moves).filter((m) => !m.skipped);
    const last = fresh.at(-1);
    if (!last || (r.winner && r.winner === me)) return;
    if (last.hit) successSound();
    else buzzSound();
  }, [r?.id, r?.moves.length]);
  useEmbedded(setTheme, () => setRules(true), g?.phase);
  function act(type: string, data: Record<string, unknown> = {}) {
    setError("");
    if (!connected || !send({ type, ...(r ? { round: r.id } : {}), ...data }))
      setError("ჯერ დაელოდე კავშირის აღდგენას");
  }
  function leave() {
    leaveSharedRoom();
  }
  const sorted = useMemo(
    () =>
      g ? [...g.players].sort((a, b) => score(g, b.id) - score(g, a.id)) : [],
    [g],
  );
  if (!session || !g)
    return (
      <main className="game-main">
        <div className="empty-state">
          <span className="spinner" />
          <h2>{terminal ? "ოთახი მიუწვდომელია" : "თამაში იხსნება…"}</h2>
          <p>{error || "ვამყარებთ კავშირს ოთახთან."}</p>
          {terminal && (
            <button className="secondary" onClick={leave}>
              საერთო ოთახში დაბრუნება
            </button>
          )}
        </div>
      </main>
    );
  const name = (id?: string) => g.players.find((p) => p.id === id)?.name;
  const chooser = r?.chooser === me,
    out = r?.out[me!],
    // One drawing for everyone: every wrong letter counts.
    shared = r ? totalMisses(r) : 0,
    drawn = shared >= maxMisses,
    myTurn = g.phase === "playing" && r?.turn === me,
    left = r?.deadline
      ? Math.max(0, Math.ceil((r.deadline - now - offset) / 1000))
      : 0,
    next = g.phase === "review" ? nextChooser(g) : undefined,
    onlineCount = g.players.filter((p) => p.online).length;
  const top = sorted.length ? score(g, sorted[0].id) : 0;
  const winners =
    g.phase === "finished" && top > 0
      ? g.players.filter((p) => score(g, p.id) === top).map((p) => p.id)
      : g.phase === "review" && r?.winner
        ? [r.winner]
        : [];
  return (
    <>
      <PartyCelebration
        event={r ? `${r.id}:${g.phase}` : g.phase}
        winners={winners}
        player={me}
        consolation={false}
      />
      <main className={g.phase === "lobby" ? "lobby-main" : "game-main hang-main"}>
        {(error || !connected) && (
          <div className={error ? "error" : "notice"} role="alert">
            {error || "კავშირი აღდგენის პროცესშია…"}
            {error && (
              <button
                className="icon-button"
                aria-label="შეტყობინების დახურვა"
                onClick={() => setError("")}
              >
                <X size={17} />
              </button>
            )}
          </div>
        )}
        {g.phase === "lobby" ? (
          <>
            <div className="room-top">
              <div>
                <span className="eyebrow">ჩამოხრჩობანა</span>
                <h1>შევიკრიბოთ და დავიწყოთ</h1>
              </div>
            </div>
            <div className="lobby-grid">
              <section className="panel">
                <div className="section-heading">
                  <h2>
                    მოთამაშეები{" "}
                    <span className="count">{g.players.length}</span>
                  </h2>
                </div>
                <p className="hint">
                  საჭიროა მინიმუმ {minimumPlayers} მოთამაშე: ერთი ჩაიფიქრებს,
                  დანარჩენები გამოიცნობენ.
                </p>
                <div className="player-list">
                  {g.players.map((p, i) => (
                    <div className="player-row" key={p.id}>
                      <span className={`avatar tone-${i % 4}`}>{p.name[0]}</span>
                      <div className="player-name">
                        <strong>
                          {p.name}
                          {p.id === me && <small> (შენ)</small>}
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
                        className={`ready-label ${p.online ? "is-ready" : ""}`}
                      >
                        {p.online ? (
                          <>
                            <Check size={15} />
                            აქ არის
                          </>
                        ) : (
                          "ოფლაინ"
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              <div className="lobby-settings">
                <section className="panel">
                  <div className="section-heading">
                    <h2>პარამეტრები</h2>
                    <span className="badge">
                      {host ? "შენ მართავ" : "მასპინძელი მართავს"}
                    </span>
                  </div>
                  <fieldset disabled={!host || !connected}>
                    <label>
                      დრო ერთ ჯერზე
                      <select
                        value={g.settings.seconds}
                        onChange={(e) =>
                          act("settings", {
                            settings: {
                              ...g.settings,
                              seconds: Number(e.target.value),
                            },
                          })
                        }
                      >
                        {turnOptions.map((s) => (
                          <option key={s} value={s}>
                            {s ? `${s} წამი` : "შეუზღუდავი"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      სიტყვების სირთულე
                      <select
                        value={g.settings.difficulty ?? "medium"}
                        onChange={(e) =>
                          act("settings", {
                            settings: {
                              ...g.settings,
                              difficulty: e.target.value,
                            },
                          })
                        }
                      >
                        {(Object.keys(difficulties) as Difficulty[]).map((d) => (
                          <option key={d} value={d}>
                            {difficulties[d].name} ·{" "}
                            {lengthLabel({ ...g.settings, difficulty: d })}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      პირველ სიტყვას ჩაიფიქრებს
                      <select
                        value={g.settings.first || ""}
                        onChange={(e) =>
                          act("settings", {
                            settings: {
                              ...g.settings,
                              first: e.target.value || undefined,
                            },
                          })
                        }
                      >
                        <option value="">მასპინძელი</option>
                        {g.players.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </fieldset>
                  <p className="hint">
                    დროის ამოწურვისას ჯერი გადადის — შეცდომად არ ითვლება.
                  </p>
                </section>
                <section className="start-panel">
                  {host ? (
                    <>
                      <button
                        className="primary full"
                        disabled={!connected || onlineCount < minimumPlayers}
                        onClick={() => act("start")}
                      >
                        <Play size={20} />
                        დავიწყოთ თამაში
                      </button>
                      <p className="hint">
                        {onlineCount < minimumPlayers
                          ? `საჭიროა კიდევ ${minimumPlayers - onlineCount} ონლაინ მოთამაშე.`
                          : "ყველაფერი მზადაა — თოკი დაჭიმულია!"}
                      </p>
                    </>
                  ) : (
                    <p className="notice">
                      დაელოდე, სანამ მასპინძელი თამაშს დაიწყებს.
                    </p>
                  )}
                </section>
              </div>
            </div>
          </>
        ) : g.phase === "finished" ? (
          <>
            <section className="panel final-hero">
              <span className="trophy-mark">
                <Trophy size={38} />
              </span>
              <div className="eyebrow">თამაში დასრულებულია</div>
              <h2>
                {top > 0
                  ? sorted
                      .filter((p) => score(g, p.id) === top)
                      .map((p) => p.name)
                      .join(" · ")
                  : "ამჯერად ფრე"}
              </h2>
              <p>
                {g.rounds.filter((x) => x.endedAt).length} რაუნდი ·{" "}
                {g.rounds.filter((x) => x.reason === "letters" || x.reason === "word").length}{" "}
                გამოცნობილი სიტყვა
              </p>
              {host ? (
                <button
                  className="primary"
                  disabled={!connected}
                  onClick={() => act("rematch")}
                >
                  <RotateCcw size={19} />
                  კიდევ ერთხელ — ლობიში დაბრუნება
                </button>
              ) : (
                <p className="hint">ხელახალ თამაშს მასპინძელი გახსნის.</p>
              )}
            </section>
            <div className="results-grid">
              <section className="panel">
                <h2>საბოლოო ქულები</h2>
                <div className="statistics">
                  {sorted.map((p, i) => (
                    <div className="score-row" key={p.id}>
                      <span>
                        {i + 1}. {p.name}
                      </span>
                      <strong>{score(g, p.id)} ქულა</strong>
                    </div>
                  ))}
                </div>
              </section>
              <History game={g} />
            </div>
          </>
        ) : (
          r && (
            <>
              <div className="score-strip" aria-label="ქულები">
                {g.players.map((p) => (
                  <div
                    className={`score-chip ${r.chooser === p.id ? "active" : ""} ${r.turn === p.id ? "turn" : ""}`}
                    key={p.id}
                  >
                    {r.chooser === p.id && <Crown size={14} />}
                    <span>
                      {p.name}
                      {p.id === me && " (შენ)"}
                    </span>
                    <strong>{score(g, p.id)}</strong>
                  </div>
                ))}
              </div>
              <div className="play-grid">
                <section className="board-panel">
                  <div className="round-bar">
                    <div>
                      <span className="eyebrow">
                        რაუნდი {g.rounds.length} ·{" "}
                        {g.phase === "choosing"
                          ? "სიტყვას ირჩევს"
                          : g.phase === "review"
                            ? "რაუნდი დასრულდა"
                            : "ახლა ასოს ირჩევს"}
                      </span>
                      <strong>
                        {g.phase === "choosing"
                          ? `${name(r.chooser)}${chooser ? " (შენ)" : ""}`
                          : g.phase === "review"
                            ? r.winner
                              ? `${name(r.winner)} იგებს!`
                              : "გამარჯვებულის გარეშე"
                            : myTurn
                              ? "შენი ჯერია!"
                              : name(r.turn)}
                      </strong>
                    </div>
                    {g.phase === "playing" && !!g.settings.seconds && (
                      <div className={`timer ${left <= 5 ? "urgent" : ""}`}>
                        <Clock size={19} />
                        <strong>{left} წმ</strong>
                      </div>
                    )}
                  </div>
                  {g.phase === "choosing" ? (
                    chooser ? (
                      <ChooseWord
                        connected={connected}
                        settings={g.settings}
                        onChoose={(word) => act("word", { word })}
                      />
                    ) : (
                      <div className="ready-overlay panel">
                        <Gallows misses={0} label="ცარიელი სახრჩობელა" />
                        <h2>{name(r.chooser)} სიტყვას ფიქრობს…</h2>
                        <p>მოემზადე — ცოტა ხანში ასოების რჩევა დაიწყება.</p>
                      </div>
                    )
                  ) : (
                    <>
                      {chooser && g.phase === "playing" && (
                        <div className="word-banner revealed">
                          <Eye size={18} />
                          <span>
                            შენი სიტყვაა — სხვები ვერ ხედავენ
                            <strong>{r.word}</strong>
                          </span>
                        </div>
                      )}
                      {/* Phone order: word, drawing, mistakes, then the
                          alphabet — all on one screen; the solve box below. */}
                      <div className={`stage panel ${out ? "is-out" : ""} ${myTurn ? "my-turn" : ""}`}>
                        <WordSlots round={r} mine={chooser} />
                        <Gallows misses={shared} hanged={drawn} />
                        <div className="miss-line">
                          <strong>
                            {drawn
                              ? "ნახატი დასრულდა 🪢"
                              : out === "wrong-word"
                                ? "არასწორი სიტყვა — გახვედი"
                                : <>საერთო შეცდომა <b>{shared}</b> / {maxMisses}</>}
                          </strong>
                          <div className="miss-dots" aria-hidden="true">
                            {Array.from({ length: maxMisses }, (_, i) => (
                              <i key={i} className={i < shared ? "on" : ""} />
                            ))}
                          </div>
                        </div>
                        {g.phase === "playing" && (
                          <small className="stage-hint">
                            {chooser
                              ? `ახლა ${name(r.turn)} ირჩევს · ${maxMisses - shared} შეცდომა დარჩათ`
                              : out
                                ? "შეგიძლია უყურო, როგორ გააგრძელებენ სხვები."
                                : myTurn
                                  ? "შენი ჯერია — სწორ ასოზე ისევ შენ აგრძელებ 👇"
                                  : `დაელოდე შენს ჯერს · ახლა ${name(r.turn)}`}
                          </small>
                        )}
                      </div>
                      {g.phase === "playing" && (
                        <Keyboard
                          round={r}
                          enabled={myTurn && connected && !out}
                          onPick={(letter) => act("letter", { letter })}
                        />
                      )}
                      {g.phase === "playing" && !chooser && !out && (
                        <SolveForm
                          connected={connected}
                          onSolve={(word) => act("solve", { word })}
                        />
                      )}
                    </>
                  )}
                </section>
                <aside className="play-aside">
                  {g.phase === "review" && (
                    <section className="panel action-panel">
                      <span className="trophy-mark small">
                        <Trophy size={25} />
                      </span>
                      <h2>
                        {r.reason === "hanged"
                          ? drawn
                            ? "ნახატი დასრულდა — ყველამ წააგო!"
                            : "ყველა გავიდა თამაშიდან!"
                          : r.reason === "word"
                            ? `${name(r.winner)} სიტყვა გამოიცნო!`
                            : r.reason === "letters"
                              ? `${name(r.winner)} ბოლო ასო გახსნა!`
                              : "რაუნდი შეწყდა"}
                      </h2>
                      <div className="word-banner revealed">
                        <Sparkles size={18} />
                        <span>
                          სიტყვა იყო<strong>{r.word}</strong>
                        </span>
                      </div>
                      <p>
                        {r.winner
                          ? `${name(r.winner)} იღებს 1 ქულას.`
                          : "ამ რაუნდში ქულა არ დაემატა."}
                      </p>
                      <div className="next-player">
                        <span>შემდეგ სიტყვას ჩაიფიქრებს</span>
                        <strong>
                          {name(next)}
                          {next === me && " (შენ)"}
                        </strong>
                      </div>
                      {host || next === me ? (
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
                          შემდეგ რაუნდს მასპინძელი ან {name(next)} გახსნის.
                        </p>
                      )}
                    </section>
                  )}
                  {g.phase !== "choosing" && (
                    <section className="panel compact-panel">
                      <h3>
                        <Users size={16} /> ამ რაუნდის რიგი
                      </h3>
                      <ol className="turn-order">
                        {turnOrder(g, r).map((id) => {
                          const p = g.players.find((x) => x.id === id)!;
                          return (
                            <li
                              key={id}
                              className={`${r.turn === id ? "turn" : ""} ${r.out[id] ? "out" : ""} ${r.winner === id ? "won" : ""}`}
                            >
                              <span className={`presence-dot ${p.online ? "online" : ""}`} />
                              <span className="order-name">
                                {p.name}
                                {id === me && " (შენ)"}
                              </span>
                              <small>
                                {r.winner === id
                                  ? "გამარჯვებული 🏆"
                                  : r.out[id]
                                    ? "არასწორი სიტყვა"
                                    : r.turn === id
                                      ? "ახლა ირჩევს…"
                                      : r.misses[id]
                                        ? `${r.misses[id]} შეცდომა`
                                        : ""}
                              </small>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  )}
                  {r.moves.length > 0 && (
                    <section className="panel compact-panel moves">
                      <h3>სვლები</h3>
                      <ol>
                        {[...r.moves].reverse().slice(0, 12).map((m, i) => (
                          <li
                            key={r.moves.length - i}
                            className={m.skipped ? "skip" : m.hit ? "hit" : "miss"}
                          >
                            {moveText(g, m)}
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                  <section className="panel compact-panel">
                    <h3>ოთახში</h3>
                    {g.players.map((p) => (
                      <div className="presence-row" key={p.id}>
                        <span className={`presence-dot ${p.online ? "online" : ""}`} />
                        <span>{p.name}</span>
                        {p.id === g.host && <small>მასპინძელი</small>}
                        {p.id === r.chooser && <Crown size={14} />}
                      </div>
                    ))}
                    {g.phase === "choosing" && (host || chooser) && (
                      <button
                        className="secondary full small-button"
                        disabled={!connected}
                        onClick={() => act("pass-choice")}
                      >
                        <Shuffle size={15} />
                        სიტყვა სხვამ ჩაიფიქროს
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
                    რაუნდების ისტორია
                    <ChevronDown size={18} />
                  </summary>
                  <History game={g} />
                </details>
              )}
            </>
          )
        )}
      </main>
      {rules && <Rules close={() => setRules(false)} />}
      {confirm === "finish" && (
        <Modal title="დავასრულოთ თამაში?" onClose={() => setConfirm(null)}>
          <p>მიმდინარე რაუნდი შეწყდება და ყველა საბოლოო ქულებს დაინახავს.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setConfirm(null)}>
              გაგრძელება
            </button>
            <button
              className="primary"
              onClick={() => {
                act("finish");
                setConfirm(null);
              }}
            >
              დასრულება
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function History({ game: g }: { game: Game }) {
  const done = g.rounds.filter((r) => r.endedAt);
  return (
    <section className="panel history">
      <h2>რაუნდები</h2>
      {done.length ? (
        done.map((r, i) => (
          <div className="history-row" key={r.id}>
            <span className="round-number">{i + 1}</span>
            <div>
              <strong>{r.word}</strong>
              <small>
                ჩაიფიქრა {g.players.find((p) => p.id === r.chooser)?.name}
              </small>
            </div>
            <span>
              {r.winner
                ? `🏆 ${g.players.find((p) => p.id === r.winner)?.name}`
                : "—"}
            </span>
          </div>
        ))
      ) : (
        <p className="hint">დასრულებული რაუნდები აქ გამოჩნდება.</p>
      )}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

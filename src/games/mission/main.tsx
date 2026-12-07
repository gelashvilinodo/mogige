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
  Target,
  Search,
  ChevronDown,
  VenetianMask,
} from "lucide-react";
import "@fontsource-variable/noto-sans-georgian";
import "../draw/style.css";
import "./style.css";
import {
  activeTask,
  catchPoints,
  counts,
  difficulties,
  formatScore,
  kinds,
  minimumPlayers,
  minuteOptions,
  modes,
  protestWindowMs,
  roundScore,
  score,
  swapCost,
  victimPenalty,
  type Claim,
  type Difficulty,
  type Game,
  type Mode,
  type Round,
} from "./game";
import { readSession, useRoom } from "./use-room";
import { PartyCelebration, buzzSound, successSound } from "../../victory";
import { useEmbedded, leaveSharedRoom } from "../../embedded";
function saved(key: string, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
/** A dialog; without `onClose` it can only be answered, not dismissed. */
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose?: () => void;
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
        close.current?.();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close.current?.();
      }}
    >
      <div className="modal-content">
        <div className="section-heading">
          <h2>{title}</h2>
          {onClose && (
            <button
              className="icon-button"
              aria-label="ფანჯრის დახურვა"
              onClick={onClose}
            >
              <X />
            </button>
          )}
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
          ყველა იღებს <strong>საიდუმლო მისიას</strong>. ილაპარაკეთ ცოცხლად ან
          ზარზე — და შეეცადე, ვინმეს ისე ათქმევინო, გააკეთებინო ან მოატანინო
          შენი მისია, რომ ვერ მიხვდეს. საჭიროა მინიმუმ {minimumPlayers}{" "}
          მოთამაშე.
        </p>
        <h3>ქულები</h3>
        <p>
          თქმა — +{kinds.say.points}, გაკეთება — +{kinds.do.points}, მოტანა — +
          {kinds.bring.points}. ვინც თქვა, გააკეთა ან მოიტანა, კარგავს{" "}
          {victimPenalty} ქულას — ასე რომ, ფრთხილად ილაპარაკე! მისიის შეცვლა{" "}
          {swapCost} ქულა ჯდება.
        </p>
        <h3>შევასრულე!</h3>
        <p>
          გამოვიდა? დააჭირე „შევასრულე!“ და მონიშნე, ვინ შეასრულა. ყველაფერი
          ნდობაზეა: მას შეტყობინება მიუვა შენი მისიით. თუ არ ეთანხმება, შეუძლია
          გააპროტესტოს — მაშინ დანარჩენები ხმას აძლევენ, და ქულა მხოლოდ
          უმრავლესობის „არა“-ზე უქმდება.
        </p>
        <h3>ვიცი შენი მისია!</h3>
        <p>
          ეჭვი გაქვს, რომ ვინმე რაღაცას გათქმევინებს? დააჭირე „ვიცი შენი
          მისია!“, აირჩიე ის და <strong>ხმამაღლა უთხარი</strong>, რა გგონია.
          თვითონ დაადასტურებს: სწორია — +{catchPoints} შენ, მისი მისია კი
          იწვის. არასწორია — −{catchPoints}.
        </p>
        <h3>სირთულე და რეჟიმი</h3>
        <p>
          მარტივზე მხოლოდ თქმის მისიებია, საშუალოზე — თქმა და გაკეთება,
          რთულზე კი მოტანაც ემატება. მასპინძელი ირჩევს: ახალი მისია
          შესრულებისთანავე, თუ ერთი მისია რაუნდში. რაუნდი დროზეა — 1-დან 30
          წუთამდე.
        </p>
      </div>
    </Modal>
  );
}
function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** Pick one of the other players. */
function PlayerPicker({
  title,
  hint,
  players,
  onPick,
  onClose,
}: {
  title: string;
  hint: string;
  players: Game["players"];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="hint">{hint}</p>
      <div className="pick-list">
        {players.map((p) => (
          <button key={p.id} className="secondary" onClick={() => onPick(p.id)}>
            <span className={`presence-dot ${p.online ? "online" : ""}`} />
            {p.name}
          </button>
        ))}
      </div>
    </Modal>
  );
}
function claimText(g: Game, c: Claim) {
  const name = (id: string) => g.players.find((p) => p.id === id)?.name;
  return `${name(c.agent)} → ${name(c.victim)}`;
}
function Feed({ game: g, round: r }: { game: Game; round: Round }) {
  const name = (id: string) => g.players.find((p) => p.id === id)?.name;
  const items = [
    ...r.claims.map((c) => ({
      at: c.at,
      key: c.id,
      tone: counts(c) ? "hit" : "skip",
      text: (
        <>
          <strong>{claimText(g, c)}</strong> „{c.text}“{" "}
          {c.protest && !c.protest.result
            ? "· ⚖️ კენჭისყრა…"
            : c.protest?.result === "overturned"
              ? "· გაუქმდა"
              : c.protest
                ? "· ძალაში დარჩა"
                : ""}{" "}
          {counts(c) && <b>+{kinds[c.kind].points}</b>}
        </>
      ),
    })),
    ...r.catches
      .filter((c) => c.result === "right" || c.result === "wrong")
      .map((c) => ({
        at: c.at,
        key: c.id,
        tone: c.result === "right" ? "hit" : "miss",
        text:
          c.result === "right" ? (
            <>
              🕵️ <strong>{name(c.catcher)} → {name(c.target)}</strong> ამოცნობილია:
              „{c.text}“ <b>+{catchPoints}</b>
            </>
          ) : (
            <>
              🕵️ <strong>{name(c.catcher)} → {name(c.target)}</strong> ვერ
              ამოიცნო <b>−{catchPoints}</b>
            </>
          ),
      })),
  ].sort((a, b) => b.at - a.at);
  if (!items.length) return null;
  return (
    <section className="panel compact-panel moves">
      <h3>რა მოხდა</h3>
      <ol>
        {items.slice(0, 15).map((i) => (
          <li key={i.key} className={i.tone}>
            {i.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
function App() {
  const [session] = useState(readSession);
  const [theme, setTheme] = useState(() => saved("mogige.theme", "dark")),
    [rules, setRules] = useState(false),
    [dialog, setDialog] = useState<
      "finish" | "end-round" | "claim" | "catch" | "swap" | null
    >(null),
    [hidden, setHidden] = useState(false),
    // Claim notices I've closed survive a reload.
    [seen, setSeenState] = useState<string[]>(() => {
      try {
        return JSON.parse(sessionStorage.getItem("mogige.mission.seen") || "[]");
      } catch {
        return [];
      }
    }),
    [now, setNow] = useState(Date.now());
  const { game: g, connected, error, setError, send, offset, terminal } =
    useRoom(session);
  function setSeen(ids: string[]) {
    const keep = ids.slice(-100);
    setSeenState(keep);
    try {
      sessionStorage.setItem("mogige.mission.seen", JSON.stringify(keep));
    } catch {}
  }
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
    setDialog(null);
    window.scrollTo({ top: 0 });
  }, [g?.phase, r?.id]);
  // Sounds for what happens to me: a chime when my mission or catch lands,
  // a buzz when I'm caught out. Events already there on (re)connect are quiet.
  const heard = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!r || !me) return;
    const events = [
      ...r.claims.map((c) => ({ key: c.id, good: c.agent === me, bad: c.victim === me })),
      ...r.catches
        .filter((c) => c.result === "right" || c.result === "wrong")
        .map((c) => ({
          key: c.id,
          good: c.catcher === me ? c.result === "right" : false,
          bad: (c.catcher === me && c.result === "wrong") || (c.target === me && c.result === "right"),
        })),
    ];
    const first = !heard.current;
    heard.current ??= new Set();
    for (const e of events) {
      if (heard.current.has(e.key)) continue;
      heard.current.add(e.key);
      if (first) continue;
      if (e.good) successSound();
      else if (e.bad) buzzSound();
    }
  }, [r?.claims.length, r?.catches.map((c) => c.result).join()]);
  useEmbedded(setTheme, () => setRules(true), g?.phase);
  function act(type: string, data: Record<string, unknown> = {}) {
    setError("");
    if (!connected || !send({ type, ...(r ? { round: r.id } : {}), ...data }))
      setError("ჯერ დაელოდე კავშირის აღდგენას");
  }
  const sorted = useMemo(
    () =>
      g ? [...g.players].sort((a, b) => score(g, b.id) - score(g, a.id)) : [],
    [g],
  );
  if (!session)
    return (
      <main className="game-main">
        <div className="empty-state">
          <h2>შედი საერთო ოთახიდან</h2>
          <button className="secondary" onClick={leaveSharedRoom}>
            საერთო ოთახში დაბრუნება
          </button>
        </div>
      </main>
    );
  if (!g)
    return (
      <main className="game-main">
        <div className="empty-state">
          <span className="spinner" />
          <h2>{terminal ? "ოთახი მიუწვდომელია" : "თამაში იხსნება…"}</h2>
          <p>{error || "ვამყარებთ კავშირს ოთახთან."}</p>
          {terminal && (
            <button className="secondary" onClick={leaveSharedRoom}>
              საერთო ოთახში დაბრუნება
            </button>
          )}
        </div>
      </main>
    );
  const name = (id?: string) => g.players.find((p) => p.id === id)?.name;
  const others = g.players.filter((p) => p.id !== me);
  const playing = g.phase === "playing" && !!r && !r.endedAt;
  const mine = r && me ? activeTask(r, me) : undefined;
  const myLast = r?.tasks.filter((t) => t.player === me).at(-1);
  const left = r ? r.deadline - now - offset : 0;
  // Things only I must answer, most urgent first.
  const askedCatch = playing
    ? r!.catches.find((c) => !c.result && c.target === me)
    : undefined;
  const myCatch = playing
    ? r!.catches.find((c) => !c.result && c.catcher === me)
    : undefined;
  const vote = playing
    ? r!.claims.find(
        (c) =>
          c.protest &&
          !c.protest.result &&
          c.protest.voters.includes(me!) &&
          !(me! in c.protest.votes),
      )
    : undefined;
  const notice = playing
    ? r!.claims.find((c) => c.victim === me && !seen.includes(c.id))
    : undefined;
  const top = sorted.length ? score(g, sorted[0].id) : 0;
  const winners =
    g.phase === "finished" && top > 0
      ? g.players.filter((p) => score(g, p.id) === top).map((p) => p.id)
      : [];
  return (
    <>
      <PartyCelebration
        event={g.phase}
        winners={winners}
        player={me}
        consolation={false}
      />
      <main className={g.phase === "lobby" ? "lobby-main" : "game-main mission-main"}>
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
                <span className="eyebrow">სპეც მისია</span>
                <h1>აგენტებო, შეიკრიბეთ</h1>
              </div>
            </div>
            <div className="lobby-grid">
              <section className="panel">
                <div className="section-heading">
                  <h2>
                    აგენტები <span className="count">{g.players.length}</span>
                  </h2>
                </div>
                <p className="hint">
                  საჭიროა მინიმუმ {minimumPlayers} მოთამაშე. ილაპარაკეთ ცოცხლად ან
                  ზარზე — მისიები ტელეფონზე მოგივათ.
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
                      <span className={`ready-label ${p.online ? "is-ready" : ""}`}>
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
                      სირთულე
                      <select
                        value={g.settings.difficulty}
                        onChange={(e) =>
                          act("settings", {
                            settings: { ...g.settings, difficulty: e.target.value },
                          })
                        }
                      >
                        {(Object.keys(difficulties) as Difficulty[]).map((d) => (
                          <option key={d} value={d}>
                            {difficulties[d].name} ·{" "}
                            {d === "easy"
                              ? "თქმა"
                              : d === "medium"
                                ? "თქმა + გაკეთება"
                                : "თქმა + გაკეთება + მოტანა"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      რეჟიმი
                      <select
                        value={g.settings.mode}
                        onChange={(e) =>
                          act("settings", {
                            settings: { ...g.settings, mode: e.target.value },
                          })
                        }
                      >
                        {(Object.keys(modes) as Mode[]).map((m) => (
                          <option key={m} value={m}>
                            {modes[m].name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      რაუნდის ხანგრძლივობა
                      <select
                        value={g.settings.minutes}
                        onChange={(e) =>
                          act("settings", {
                            settings: { ...g.settings, minutes: Number(e.target.value) },
                          })
                        }
                      >
                        {minuteOptions.map((m) => (
                          <option key={m} value={m}>
                            {m} წუთი
                          </option>
                        ))}
                      </select>
                    </label>
                  </fieldset>
                  <p className="hint">{modes[g.settings.mode].hint}</p>
                </section>
                <section className="start-panel">
                  {host ? (
                    <>
                      <button
                        className="primary full"
                        disabled={
                          !connected ||
                          g.players.filter((p) => p.online).length < minimumPlayers
                        }
                        onClick={() => act("start")}
                      >
                        <Play size={20} />
                        მისიების დარიგება
                      </button>
                      <p className="hint">
                        {g.players.filter((p) => p.online).length < minimumPlayers
                          ? `საჭიროა კიდევ ${minimumPlayers - g.players.filter((p) => p.online).length} ონლაინ მოთამაშე.`
                          : "ყველაფერი მზადაა — დავიწყოთ ოპერაცია!"}
                      </p>
                    </>
                  ) : (
                    <p className="notice">დაელოდე, სანამ მასპინძელი მისიებს დაარიგებს.</p>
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
              <div className="eyebrow">ოპერაცია დასრულებულია</div>
              <h2>
                {top > 0
                  ? sorted
                      .filter((p) => score(g, p.id) === top)
                      .map((p) => p.name)
                      .join(" · ")
                  : "ამჯერად ყველა ფრთხილი იყო"}
              </h2>
              <p>
                {g.rounds.length} რაუნდი ·{" "}
                {g.rounds.reduce((n, x) => n + x.claims.filter(counts).length, 0)}{" "}
                შესრულებული მისია
              </p>
              {host ? (
                <button className="primary" disabled={!connected} onClick={() => act("rematch")}>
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
                      <strong>{formatScore(score(g, p.id))} ქულა</strong>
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
                  <div className="score-chip" key={p.id}>
                    <span>
                      {p.name}
                      {p.id === me && " (შენ)"}
                    </span>
                    <strong>{formatScore(score(g, p.id))}</strong>
                  </div>
                ))}
              </div>
              <div className="play-grid">
                <section className="board-panel">
                  <div className="round-bar">
                    <div>
                      <span className="eyebrow">
                        რაუნდი {g.rounds.length} · {modes[g.settings.mode].name}
                      </span>
                      <strong>{playing ? "ოპერაცია მიმდინარეობს" : "რაუნდი დასრულდა"}</strong>
                    </div>
                    {playing && (
                      <div className={`timer ${left <= 30000 ? "urgent" : ""}`}>
                        <Clock size={19} />
                        <strong>{clock(left)}</strong>
                      </div>
                    )}
                  </div>
                  {playing ? (
                    <>
                      {mine ? (
                        <section className={`panel mission-card kind-${mine.kind}`}>
                          <div className="mission-top">
                            <span className="kind-badge">
                              {kinds[mine.kind!].name} · +{kinds[mine.kind!].points}
                            </span>
                            <button
                              className="icon-button"
                              aria-label={hidden ? "მისიის ჩვენება" : "მისიის დამალვა"}
                              onClick={() => setHidden(!hidden)}
                            >
                              {hidden ? <Eye size={19} /> : <EyeOff size={19} />}
                            </button>
                          </div>
                          <span className="eyebrow">შენი საიდუმლო მისია</span>
                          <p
                            className={`mission-text ${hidden ? "is-hidden" : ""}`}
                            onClick={() => hidden && setHidden(false)}
                          >
                            {mine.text}
                          </p>
                          <button
                            className="primary full"
                            disabled={!connected}
                            onClick={() => setDialog("claim")}
                          >
                            <Target size={19} />
                            შევასრულე!
                          </button>
                          <button
                            className="text-button swap-button"
                            disabled={!connected}
                            onClick={() => setDialog("swap")}
                          >
                            <Shuffle size={15} />
                            მისიის შეცვლა (−{swapCost})
                          </button>
                        </section>
                      ) : (
                        <section className="panel mission-card is-done">
                          <span className="aside-icon">
                            <VenetianMask size={26} />
                          </span>
                          <h2>
                            {myLast?.status === "caught"
                              ? "შენი მისია ამოიცნეს!"
                              : "მისია შესრულებულია!"}
                          </h2>
                          <p className="hint">
                            ამ რაუნდში ახალი მისია აღარ გაქვს — მაგრამ სხვების
                            დაჭერა ისევ შეგიძლია. ფრთხილად ილაპარაკე!
                          </p>
                        </section>
                      )}
                      {myCatch ? (
                        <div className="catch-wait panel">
                          <Search size={18} />
                          <span>
                            ახლა <strong>ხმამაღლა თქვი</strong>, რა გგონია მისი
                            მისია — {name(myCatch.target)} დაადასტურებს.
                          </span>
                        </div>
                      ) : (
                        <button
                          className="secondary full catch-button"
                          disabled={!connected}
                          onClick={() => setDialog("catch")}
                        >
                          <Search size={18} />
                          ვიცი შენი მისია!
                        </button>
                      )}
                    </>
                  ) : (
                    <RoundReview game={g} round={r} me={me} />
                  )}
                </section>
                <aside className="play-aside">
                  {!playing && (
                    <section className="panel action-panel">
                      <span className="trophy-mark small">
                        <Trophy size={25} />
                      </span>
                      <h2>რაუნდი {g.rounds.length} დასრულდა</h2>
                      {host ? (
                        <>
                          <button className="primary full" disabled={!connected} onClick={() => act("next")}>
                            <Play size={18} />
                            ახალი მისიები
                          </button>
                          <button
                            className="text-button finish-button"
                            disabled={!connected}
                            onClick={() => setDialog("finish")}
                          >
                            <Flag size={17} />
                            თამაშის დასრულება
                          </button>
                        </>
                      ) : (
                        <p className="hint">ახალ რაუნდს მასპინძელი დაიწყებს.</p>
                      )}
                    </section>
                  )}
                  <Feed game={g} round={r} />
                  <section className="panel compact-panel">
                    <h3>ოთახში</h3>
                    {g.players.map((p) => (
                      <div className="presence-row" key={p.id}>
                        <span className={`presence-dot ${p.online ? "online" : ""}`} />
                        <span>{p.name}</span>
                        {p.id === g.host && <small>მასპინძელი</small>}
                      </div>
                    ))}
                    {host && playing && (
                      <>
                        <button
                          className="text-button finish-button"
                          disabled={!connected}
                          onClick={() => setDialog("end-round")}
                        >
                          <Clock size={17} />
                          რაუნდის დასრულება ახლავე
                        </button>
                        <button
                          className="text-button finish-button"
                          disabled={!connected}
                          onClick={() => setDialog("finish")}
                        >
                          <Flag size={17} />
                          თამაშის დასრულება
                        </button>
                      </>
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
      {askedCatch ? (
        <Modal title={`🕵️ ${name(askedCatch.catcher)} ამბობს, რომ შენი მისია იცის`}>
          <p>მოუსმინე, რას ამბობს. შენი მისიაა:</p>
          <p className="quote">„{mine?.text}“</p>
          <p className="hint">გამოიცნო? გულწრფელად უპასუხე.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => act("answer", { catch: askedCatch.id, right: false })}>
              ვერ გამოიცნო
            </button>
            <button className="primary" onClick={() => act("answer", { catch: askedCatch.id, right: true })}>
              კი, გამოიცნო
            </button>
          </div>
        </Modal>
      ) : vote ? (
        <Modal title="⚖️ პროტესტი">
          <p className="quote">„{vote.text}“</p>
          <p>
            აგენტი: <strong>{name(vote.agent)}</strong> · შემსრულებელი:{" "}
            <strong>{name(vote.victim)}</strong>
          </p>
          <p>
            {name(vote.victim)} ამბობს, რომ არ შეუსრულებია. როგორ იყო?
          </p>
          <p className="hint">
            დარჩა {clock(vote.protest!.deadline - now - offset)} · თუ უმრავლესობა
            „არა“-ს არ იტყვის, ქულა ძალაში რჩება.
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => act("vote", { claim: vote.id, said: false })}>
              არა
            </button>
            <button className="primary" onClick={() => act("vote", { claim: vote.id, said: true })}>
              კი, შეასრულა
            </button>
          </div>
        </Modal>
      ) : notice ? (
        <Modal title="🎯 მოგიგეს!" onClose={() => setSeen([...seen, notice.id])}>
          <p>
            აგენტი <strong>{name(notice.agent)}</strong> · საიდუმლო მისია:
          </p>
          <p className="quote">„{notice.text}“</p>
          <p>
            და შენ შეასრულე! {name(notice.agent)} იღებს +{kinds[notice.kind].points},
            შენ — −{victimPenalty}.
          </p>
          <div className="modal-actions">
            <button className="primary" onClick={() => setSeen([...seen, notice.id])}>
              გასაგებია
            </button>
          </div>
          {!notice.protest && now + offset - notice.at < protestWindowMs && (
            <button
              className="protest-link"
              onClick={() => {
                act("protest", { claim: notice.id });
                setSeen([...seen, notice.id]);
              }}
            >
              ვაპროტესტებ
            </button>
          )}
        </Modal>
      ) : null}
      {dialog === "claim" && mine && (
        <PlayerPicker
          title="ვინ შეასრულა?"
          hint={`„${mine.text}“ — მონიშნე, ვინ შეასრულა.`}
          players={others}
          onClose={() => setDialog(null)}
          onPick={(victim) => {
            act("claim", { task: mine.id, victim });
            setDialog(null);
          }}
        />
      )}
      {dialog === "catch" && (
        <PlayerPicker
          title="ვისი მისია იცი?"
          hint={`აირჩიე მოთამაშე და ხმამაღლა უთხარი, რა გგონია. სწორია — +${catchPoints}, არასწორი — −${catchPoints}.`}
          players={others.filter((p) => activeTask(r!, p.id))}
          onClose={() => setDialog(null)}
          onPick={(target) => {
            act("catch", { target });
            setDialog(null);
          }}
        />
      )}
      {dialog === "swap" && mine && (
        <Modal title="შევცვალოთ მისია?" onClose={() => setDialog(null)}>
          <p>ახალ მისიას მიიღებ, მაგრამ დაგაკლდება {swapCost} ქულა.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDialog(null)}>
              დავრჩები
            </button>
            <button
              className="primary"
              onClick={() => {
                act("swap", { task: mine.id });
                setDialog(null);
              }}
            >
              შეცვლა
            </button>
          </div>
        </Modal>
      )}
      {dialog === "end-round" && (
        <Modal title="დავასრულოთ რაუნდი?" onClose={() => setDialog(null)}>
          <p>დრო ახლავე ამოიწურება და ყველა დაინახავს, ვის რა მისია ჰქონდა.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDialog(null)}>
              გაგრძელება
            </button>
            <button
              className="primary"
              onClick={() => {
                act("end-round");
                setDialog(null);
              }}
            >
              დასრულება
            </button>
          </div>
        </Modal>
      )}
      {dialog === "finish" && (
        <Modal title="დავასრულოთ თამაში?" onClose={() => setDialog(null)}>
          <p>მიმდინარე რაუნდი შეწყდება და ყველა საბოლოო ქულებს დაინახავს.</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDialog(null)}>
              გაგრძელება
            </button>
            <button
              className="primary"
              onClick={() => {
                act("finish");
                setDialog(null);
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
const outcome: Record<string, string> = {
  done: "✅ შესრულდა",
  caught: "🕵️ ამოიცნეს",
  swapped: "🔄 შეიცვალა",
  expired: "⌛ ვერ მოასწრო",
};
/** Every mission of the round, revealed, with the round's scores. */
function RoundReview({ game: g, round: r, me }: { game: Game; round: Round; me?: string }) {
  const ranked = [...g.players].sort((a, b) => roundScore(r, b.id) - roundScore(r, a.id));
  return (
    <section className="panel review-panel">
      <h2>ვის რა მისია ჰქონდა</h2>
      {ranked.map((p) => (
        <div className="review-player" key={p.id}>
          <div className="review-head">
            <strong>
              {p.name}
              {p.id === me && " (შენ)"}
            </strong>
            <b>{formatScore(roundScore(r, p.id))}</b>
          </div>
          <ul>
            {r.tasks
              .filter((t) => t.player === p.id)
              .map((t) => {
                const c = r.claims.find((c) => c.task === t.id),
                  cancelled = c && !counts(c);
                return (
                  <li key={t.id} className={cancelled ? "cancelled" : t.status}>
                    <span>{t.text}</span>
                    <small>
                      {cancelled ? "⚖️ გაუქმდა" : outcome[t.status]}
                      {c && ` · ${g.players.find((x) => x.id === c.victim)?.name}`}
                    </small>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </section>
  );
}
function History({ game: g }: { game: Game }) {
  const done = g.rounds.filter((r) => r.endedAt);
  return (
    <section className="panel history">
      <h2>რაუნდები</h2>
      {done.length ? (
        done.map((r, i) => {
          const best = [...g.players].sort((a, b) => roundScore(r, b.id) - roundScore(r, a.id))[0];
          return (
            <div className="history-row" key={r.id}>
              <span className="round-number">{i + 1}</span>
              <div>
                <strong>{r.claims.filter(counts).length} შესრულებული მისია</strong>
                <small>{r.catches.filter((c) => c.result === "right").length} ამოცნობა</small>
              </div>
              <span>
                {best && roundScore(r, best.id) > 0
                  ? `🏆 ${best.name} ${formatScore(roundScore(r, best.id))}`
                  : "—"}
              </span>
            </div>
          );
        })
      ) : (
        <p className="hint">დასრულებული რაუნდები აქ გამოჩნდება.</p>
      )}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

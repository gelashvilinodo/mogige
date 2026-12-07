import { useEffect, useRef, useState } from "react";
import { points, type Game } from "./game";
import "./victory.css";

// Unlock audio during a gesture, before the asynchronous winning response arrives.
let audio: AudioContext | undefined;
export function prepareVictorySound() {
  try {
    if (localStorage.getItem("mogige.sound") === "off") return;
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch {}
}
function soundOn() {
  return (
    localStorage.getItem("mogige.sound") !== "off" &&
    !!audio &&
    audio.state === "running"
  );
}
/** Plays [frequency, start offset, length] notes; `to` bends each note. */
function notes(
  list: [number, number, number, number?][],
  type: OscillatorType,
  gain: number,
) {
  if (!soundOn()) return;
  const now = audio!.currentTime;
  for (const [frequency, at, length, to] of list) {
    const tone = audio!.createOscillator(),
      volume = audio!.createGain();
    const start = now + at,
      end = start + length;
    tone.type = type;
    tone.frequency.setValueAtTime(frequency, start);
    if (to) tone.frequency.linearRampToValueAtTime(to, end);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(gain, start + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(volume).connect(audio!.destination);
    tone.start(start);
    tone.stop(end);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
  }
}
/** A bright two-note "ding-ding" for a right answer. */
export function successSound() {
  notes(
    [
      [880, 0, 0.14],
      [1318.5, 0.09, 0.32],
    ],
    "triangle",
    0.11,
  );
}
/** A low game-show buzzer for a wrong answer. */
export function buzzSound() {
  notes(
    [
      [146.8, 0, 0.42, 130.8],
      [155.6, 0, 0.42, 138.6],
    ],
    "sawtooth",
    0.045,
  );
}
function fanfare() {
  notes(
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].map(
      (f, i) => [f, i * 0.13, i === 5 ? 0.55 : 0.2] as [number, number, number],
    ),
    "triangle",
    0.12,
  );
}
// A short, friendly "wah-wah" for everyone who didn't win this time.
function consolation() {
  notes(
    [392, 370, 349.23, 311.13].map(
      (f, i) =>
        [f, i * 0.22, i === 3 ? 0.6 : 0.24, i === 3 ? f * 0.94 : undefined] as [
          number,
          number,
          number,
          number?,
        ],
    ),
    "sine",
    0.06,
  );
}
const winLines = ["შენ მოიგე!", "ჩემპიონი!", "აი ეს არის!", "ბრავო, ბრავო!"],
  loseLines = ["ახლოს იყავი!", "შემდეგ ჯერზე!", "რევანში?", "არაუშავს, კიდევ ერთი!"];
const pick = (list: string[], seed: string) =>
  list[[...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % list.length];
export function Victory({
  game,
  player,
}: {
  game: Game | null;
  player?: string;
}) {
  const round = game?.rounds.at(-1);
  const top = game
    ? Math.max(0, ...game.players.map((p) => points(game, p.id)))
    : 0;
  const winners =
    game?.phase === "finished" && top > 0
      ? game.players.filter((p) => points(game, p.id) === top).map((p) => p.id)
      : game?.phase === "review" && round?.winner
        ? [round.winner]
        : [];
  return (
    <PartyCelebration
      event={
        round ? `${round.id}:${game?.phase}:${round.winner || ""}` : undefined
      }
      winners={winners}
      player={player}
    />
  );
}
export function PartyCelebration({
  event,
  winners,
  player,
  consolation: wahWah = true,
}: {
  event?: string;
  winners: string[];
  player?: string;
  /** Play the "wah-wah" for players who didn't win. */
  consolation?: boolean;
}) {
  const previous = useRef<string | undefined>(undefined);
  const [celebrating, setCelebrating] = useState(false);
  const [line, setLine] = useState("");
  const winnerKey = winners.join(",");
  useEffect(() => {
    const unlock = () => prepareVictorySound();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  useEffect(() => {
    if (!event) return;
    const state = `${event}:${winnerKey}`;
    const changed =
      previous.current !== undefined && previous.current !== state;
    previous.current = state;
    if (!changed || !winnerKey) {
      setCelebrating(false);
      return;
    }
    setCelebrating(true);
    const won = !!player && winners.includes(player);
    setLine(player ? pick(won ? winLines : loseLines, state) : "");
    if (won) fanfare();
    else if (player && wahWah) consolation();
    const timer = window.setTimeout(() => setCelebrating(false), 4500);
    return () => window.clearTimeout(timer);
  }, [event, winnerKey, player]);
  if (!celebrating) return null;
  const won = !!player && winners.includes(player);
  return (
    <div
      className={`victory-confetti ${won ? "won" : player ? "lost" : ""}`}
      aria-hidden="true"
    >
      {line && (
        <div className="victory-toast">
          <span>{won ? "🏆" : "🫠"}</span>
          {line}
        </div>
      )}
      {Array.from({ length: 48 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: ["#fbbf24", "#34d399", "#a78bfa", "#fb7185", "#38bdf8"][
              i % 5
            ],
            animationDelay: `${(i % 9) * 0.09}s`,
            animationDuration: `${2.2 + (i % 7) * 0.2}s`,
          }}
        />
      ))}
    </div>
  );
}

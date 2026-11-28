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
function fanfare() {
  if (
    localStorage.getItem("mogige.sound") === "off" ||
    !audio ||
    audio.state !== "running"
  )
    return;
  const now = audio.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((frequency, i) => {
    const tone = audio!.createOscillator(),
      volume = audio!.createGain();
    const start = now + i * 0.13,
      end = start + (i === 5 ? 0.55 : 0.2);
    tone.type = "triangle";
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.12, start + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(volume).connect(audio!.destination);
    tone.start(start);
    tone.stop(end);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
  });
}
// A short, friendly "wah-wah" for everyone who didn't win this time.
function consolation() {
  if (
    localStorage.getItem("mogige.sound") === "off" ||
    !audio ||
    audio.state !== "running"
  )
    return;
  const now = audio.currentTime;
  [392, 370, 349.23, 311.13].forEach((frequency, i) => {
    const tone = audio!.createOscillator(),
      volume = audio!.createGain();
    const start = now + i * 0.22,
      end = start + (i === 3 ? 0.6 : 0.24);
    tone.type = "sine";
    tone.frequency.setValueAtTime(frequency, start);
    if (i === 3) tone.frequency.linearRampToValueAtTime(frequency * 0.94, end);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.06, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(volume).connect(audio!.destination);
    tone.start(start);
    tone.stop(end);
    tone.onended = () => {
      tone.disconnect();
      volume.disconnect();
    };
  });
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
}: {
  event?: string;
  winners: string[];
  player?: string;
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
    else if (player) consolation();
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

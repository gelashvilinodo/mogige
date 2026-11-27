import { total, winners, type Game } from "./game";

// Render locally: no names, words or images are sent to another service.
export async function createResultCard(
  game: Game,
  round?: number,
): Promise<Blob> {
  await document.fonts.load('800 48px "Noto Sans Georgian Variable"');
  await document.fonts.ready;
  const players = [...game.players].sort(
    (a, b) => total(game, b.id, round) - total(game, a.id, round),
  );
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 780 + players.length * 116;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("ბარათის შექმნა ვერ მოხერხდა");
  const font = (size: number, weight = 600) => {
    ctx.font = `${weight} ${size}px "Noto Sans Georgian Variable", sans-serif`;
  };
  const text = (value: string, x: number, y: number, maxWidth: number) => {
    let fitted = value;
    while (ctx.measureText(fitted).width > maxWidth && fitted.length > 1)
      fitted = fitted.slice(0, -2) + "…";
    ctx.fillText(fitted, x, y);
  };
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
  ) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  ctx.fillStyle = "#121820";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  box(68, 64, 80, 80, 23, "#c2ef74");
  ctx.fillStyle = "#172411";
  font(64, 900);
  ctx.fillText("ქ", 82, 123);
  ctx.fillStyle = "#edf0f4";
  font(32, 800);
  ctx.fillText("ქალაქობანა", 170, 100);
  ctx.fillStyle = "#9aa7b5";
  font(20, 400);
  ctx.fillText("ერთი ასო, ათასი იდეა", 170, 136);
  ctx.fillStyle = "#c2ef74";
  font(22);
  ctx.fillText(
    round === undefined
      ? "საღამოს შედეგები"
      : `რაუნდი ${round + 1} · ${game.rounds[round].letter}`,
    68,
    222,
  );
  ctx.fillStyle = "#edf0f4";
  font(52, 900);
  ctx.fillText("ტვინები გადავახურეთ.", 68, 308);
  font(25, 400);
  ctx.fillStyle = "#9aa7b5";
  ctx.fillText("სიტყვები მოვიფიქრეთ. მეგობრობა გადავარჩინეთ.", 68, 363);
  const winnerIds = new Set(winners(game, round).map((p) => p.id));
  players.forEach((p, i) => {
    const y = 418 + i * 116,
      win = winnerIds.has(p.id);
    box(68, y, 944, 96, 20, win ? "#c2ef74" : "#202b36");
    ctx.fillStyle = win ? "#172411" : "#9aa7b5";
    font(23, 800);
    const rank =
      players.findIndex(
        (other) => total(game, other.id, round) === total(game, p.id, round),
      ) + 1;
    ctx.fillText(String(rank).padStart(2, "0"), 94, y + 60);
    font(30, 700);
    ctx.fillStyle = win ? "#172411" : "#edf0f4";
    text(p.name, 162, y + 60, 590);
    ctx.textAlign = "right";
    font(36, 900);
    ctx.fillText(String(total(game, p.id, round)), 969, y + 47);
    font(17, 500);
    ctx.fillText("ქულა", 969, y + 76);
    ctx.textAlign = "left";
  });
  const bottom = canvas.height - 190;
  ctx.strokeStyle = "#303b48";
  ctx.beginPath();
  ctx.moveTo(68, bottom - 28);
  ctx.lineTo(1012, bottom - 28);
  ctx.stroke();
  ctx.fillStyle = "#edf0f4";
  font(25, 700);
  ctx.fillText("ვინც წააგო, შემდეგ ასოზე გელოდებათ.", 68, bottom + 25);
  ctx.fillStyle = "#9aa7b5";
  font(21, 400);
  ctx.fillText(
    `${round === undefined ? game.rounds.length + " რაუნდი" : "ერთი რაუნდი"} · ${players.length} მოთამაშე · უამრავი ვერსია`,
    68,
    bottom + 74,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("ბარათი ვერ შეინახა")),
      "image/png",
    ),
  );
}

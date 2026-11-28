import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";
import type { Board, Point } from "./game";
type Props = {
  board: Board;
  enabled: boolean;
  send: (b: Record<string, unknown>) => boolean;
};
function line(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  width: number,
  height: number,
  from = 0,
) {
  if (!points.length) return;
  ctx.strokeStyle = "#141820";
  ctx.fillStyle = "#141820";
  ctx.lineWidth = width * 0.008;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(
      points[0][0] * width,
      points[0][1] * height,
      ctx.lineWidth / 2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    return;
  }
  ctx.beginPath();
  const start = Math.max(0, from - 1);
  ctx.moveTo(points[start][0] * width, points[start][1] * height);
  for (let i = start + 1; i < points.length; i++)
    ctx.lineTo(points[i][0] * width, points[i][1] * height);
  ctx.stroke();
}
export function DrawingCanvas({ board, enabled, send }: Props) {
  const base = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    wrap = useRef<HTMLDivElement>(null);
  const current = useRef<{
    id: string;
    pointer: number;
    points: Point[];
    queued: Point[];
    seq: number;
  } | null>(null);
  const pending = useRef(new Map<string, Point[]>()),
    cache = useRef({
      round: "",
      revision: -1,
      epoch: -1,
      counts: new Map<string, number>(),
    });
  const boardRef = useRef(board),
    enabledRef = useRef(enabled);
  boardRef.current = board;
  enabledRef.current = enabled;
  const [size, setSize] = useState({ width: 0, height: 0 }),
    [confirm, setConfirm] = useState(false),
    [waiting, setWaiting] = useState(false);
  const redrawOverlay = () => {
    const el = overlay.current;
    if (!el) return;
    const ctx = el.getContext("2d")!;
    ctx.clearRect(0, 0, size.width, size.height);
    for (const pts of pending.current.values())
      line(ctx, pts, size.width, size.height);
  };
  useLayoutEffect(() => {
    const el = wrap.current!;
    const observer = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const ref of [base, overlay]) {
      const el = ref.current!;
      el.width = Math.round(size.width * dpr);
      el.height = Math.round(size.height * dpr);
      el.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    cache.current = { round: "", revision: -1, epoch: -1, counts: new Map() };
  }, [size]);
  useLayoutEffect(() => {
    const ctx = base.current!.getContext("2d")!;
    const c = cache.current;
    if (
      c.round !== board.round ||
      c.revision !== board.revision ||
      c.epoch !== board.epoch ||
      board.strokes.length < c.counts.size
    ) {
      ctx.clearRect(0, 0, size.width, size.height);
      c.counts.clear();
      c.round = board.round;
      c.revision = board.revision;
      c.epoch = board.epoch || 0;
    }
    for (const stroke of board.strokes) {
      const drawn = c.counts.get(stroke.id) || 0;
      if (drawn < stroke.points.length)
        line(ctx, stroke.points, size.width, size.height, drawn);
      c.counts.set(stroke.id, stroke.points.length);
      if (stroke.ended) pending.current.delete(stroke.id);
    }
    setWaiting(pending.current.size > 0);
    redrawOverlay();
  }, [board, size]);
  useEffect(() => {
    current.current = null;
    pending.current.clear();
    setWaiting(false);
    setConfirm(false);
    redrawOverlay();
  }, [board.round, board.revision, board.epoch, enabled]);
  useEffect(
    () => () => {
      current.current = null;
      pending.current.clear();
    },
    [],
  );
  const flush = (end = false) => {
    const stroke = current.current;
    if (!stroke) return;
    const b = boardRef.current;
    while (stroke.queued.length || end) {
      const points = stroke.queued.splice(0, 64),
        isEnd = end && stroke.queued.length === 0;
      if (
        !send({
          type: "ink",
          round: b.round,
          revision: b.revision,
          stroke: stroke.id,
          seq: stroke.seq++,
          points,
          end: isEnd,
        })
      ) {
        current.current = null;
        pending.current.clear();
        setWaiting(false);
        redrawOverlay();
        return;
      }
      if (isEnd) break;
    }
    if (end) current.current = null;
  };
  useEffect(() => {
    const t = setInterval(() => {
      if (current.current) flush();
    }, 50);
    return () => clearInterval(t);
  }, [send]);
  const point = (e: { clientX: number; clientY: number }): Point => {
    const r = wrap.current!.getBoundingClientRect();
    return [
      Math.round(
        Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 10000,
      ) / 10000,
      Math.round(
        Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 10000,
      ) / 10000,
    ];
  };
  return (
    <div className="drawing">
      <div ref={wrap} className={`paper ${enabled ? "can-draw" : ""}`}>
        <canvas ref={base} aria-label="მიმდინარე ნახატი" role="img" />
        <canvas
          ref={overlay}
          aria-label={enabled ? "დახატე თითით ან მაუსით" : "ნახატის ყურება"}
          role="img"
          onPointerDown={(e) => {
            if (!enabled || current.current || e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const id = crypto.randomUUID(),
              p = point(e);
            current.current = {
              id,
              pointer: e.pointerId,
              points: [p],
              queued: [p],
              seq: 0,
            };
            pending.current.set(id, current.current.points);
            setWaiting(true);
            redrawOverlay();
          }}
          onPointerMove={(e) => {
            const s = current.current;
            if (!s || s.pointer !== e.pointerId || !enabledRef.current) return;
            e.preventDefault();
            const p = point(e),
              last = s.points.at(-1)!;
            if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.0015) return;
            s.points.push(p);
            s.queued.push(p);
            if (s.queued.length >= 64) flush();
            const ctx = overlay.current!.getContext("2d")!;
            line(ctx, s.points, size.width, size.height, s.points.length - 1);
          }}
          onPointerUp={(e) => {
            if (current.current?.pointer === e.pointerId) flush(true);
          }}
          onPointerCancel={() => flush(true)}
          onLostPointerCapture={() => {
            if (current.current) flush(true);
          }}
        />
        {!board.strokes.length && !waiting && (
          <div className="paper-hint" aria-hidden="true">
            <span>✎</span>
            <strong>{enabled ? "დახატე აქ" : "ნახატი აქ გამოჩნდება"}</strong>
            <small>
              {enabled
                ? "მარტივად, თითით ან მაუსით"
                : "მხატვარი ხატავს — დაიძახე ან ჩაწერე პასუხი"}
            </small>
          </div>
        )}
      </div>
      {enabled && (
        <div className="canvas-tools">
          <span className="brush-sample" />
          <span>შავი ფუნჯი</span>
          <div className="spacer" />
          <button
            className="icon-button"
            aria-label="ბოლო ხაზის გაუქმება"
            disabled={!board.strokes.length || waiting}
            onClick={() =>
              send({
                type: "undo",
                round: board.round,
                revision: board.revision,
              })
            }
          >
            <Undo2 size={20} />
          </button>
          <button
            className="icon-button"
            aria-label="ნახატის გასუფთავება"
            disabled={!board.strokes.length || waiting}
            onClick={() => setConfirm(true)}
          >
            <Trash2 size={20} />
          </button>
        </div>
      )}
      {confirm && (
        <div className="inline-confirm">
          <span>მთელი ნახატი წაიშალოს?</span>
          <button
            className="danger small-button"
            onClick={() => {
              send({
                type: "clear",
                round: board.round,
                revision: board.revision,
              });
              setConfirm(false);
            }}
          >
            გასუფთავება
          </button>
          <button
            className="secondary small-button"
            onClick={() => setConfirm(false)}
          >
            გაუქმება
          </button>
        </div>
      )}
      {board.points > 50000 && (
        <p className="hint">
          დაფა თითქმის შეივსო. შეგიძლია ბოლო ხაზები გააუქმო ან დაფა გაასუფთავო.
        </p>
      )}
    </div>
  );
}

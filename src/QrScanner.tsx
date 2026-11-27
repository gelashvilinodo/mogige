import { useEffect, useRef, useState } from "react";
import { Camera, ScanLine } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import { roomCodeFromQr } from "./room-code";
export function QrScanner({ onScan }: { onScan: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    controls = useRef<IScannerControls | null>(null),
    attempt = useRef(0);
  const [status, setStatus] = useState<"idle" | "starting" | "scanning">(
      "idle",
    ),
    [error, setError] = useState("");
  const stop = () => {
    attempt.current++;
    controls.current?.stop();
    controls.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") {
        stop();
        setStatus("idle");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, []);
  async function start() {
    stop();
    const current = attempt.current;
    setError("");
    setStatus("starting");
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        throw Error(
          "კამერა უსაფრთხო HTTPS მისამართზე მუშაობს. შეგიძლია ოთახის კოდი ხელით ჩაწერო.",
        );
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (current !== attempt.current) return;
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (current !== attempt.current) {
        camera.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = camera;
      const reader = new BrowserQRCodeReader(undefined, {
        delayBetweenScanAttempts: 200,
        delayBetweenScanSuccess: 500,
      });
      const scanning = await reader.decodeFromStream(
        camera,
        video.current!,
        (result, _error, control) => {
          if (!result || current !== attempt.current) return;
          const code = roomCodeFromQr(result.getText());
          if (!code) {
            setError(
              "ეს ოთახის მოწვევის QR არ არის. დაასკანერე თამაშის ოთახში ნაჩვენები კოდი.",
            );
            return;
          }
          control.stop();
          stop();
          onScan(code);
        },
      );
      if (current !== attempt.current) {
        scanning.stop();
        camera.getTracks().forEach((t) => t.stop());
        return;
      }
      controls.current = scanning;
      setStatus("scanning");
    } catch (e) {
      if (current !== attempt.current) return;
      stop();
      setStatus("idle");
      const name = e instanceof Error ? e.name : "";
      setError(
        name === "NotAllowedError"
          ? "კამერის გამოყენება არ არის ნებადართული. ბრაუზერის პარამეტრებში დაუშვი კამერა ან კოდი ხელით ჩაწერე."
          : name === "NotFoundError"
            ? "კამერა ვერ მოიძებნა. ოთახის კოდი ხელით ჩაწერე."
            : name === "NotReadableError"
              ? "კამერა დაკავებულია. დახურე სხვა პროგრამა, რომელიც კამერას იყენებს, და სცადე ხელახლა."
              : e instanceof Error && e.message.startsWith("კამერა უსაფრთხო")
                ? e.message
                : "კამერა ვერ ჩაირთო. სცადე ხელახლა ან ოთახის კოდი ხელით ჩაწერე.",
      );
    }
  }
  return (
    <div className="qr-scanner">
      <p>
        მიუშვირე უკანა კამერა მეგობრის ოთახში ნაჩვენებ QR-ს. კოდი აქვე შეივსება
        — ამავე ვებაპში დარჩები.
      </p>
      <div className="scanner-preview">
        <video
          ref={video}
          muted
          autoPlay
          playsInline
          aria-label="QR სკანერის კამერა"
        />
        {status !== "scanning" && (
          <div className="scanner-placeholder">
            <ScanLine size={48} />
            <span>
              {status === "starting"
                ? "კამერა ირთვება…"
                : "ოთახის QR მოათავსე კამერის წინ"}
            </span>
          </div>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="hint">
        ვიდეო მუშავდება მხოლოდ შენს მოწყობილობაზე. ვიდეო არ იგზავნება და არ
        ინახება.
      </p>
      {status === "scanning" ? (
        <button
          className="secondary full"
          onClick={() => {
            stop();
            setStatus("idle");
          }}
        >
          კამერის გამორთვა
        </button>
      ) : (
        <button
          className="primary full"
          disabled={status === "starting"}
          onClick={() => void start()}
        >
          <Camera size={20} />
          {status === "starting" ? "მოიცადე…" : "კამერის ჩართვა"}
        </button>
      )}
    </div>
  );
}

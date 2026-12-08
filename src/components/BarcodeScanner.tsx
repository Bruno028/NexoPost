"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Flashlight, FlashlightOff, ScanLine, TriangleAlert, X } from "lucide-react";

// Lector de códigos de barras con la cámara del celular.
// Usa el lector nativo del navegador (Chrome/Android) y, si no existe (iPhone), la librería ZXing.

export type ScanResult = { ok: boolean; message: string } | void;

type NativeDetector = { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type NativeDetectorCtor = {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"];

let audioCtx: AudioContext | undefined;
function beep(ok: boolean) {
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = ok ? 1250 : 380;
    g.gain.setValueAtTime(0.15, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (ok ? 0.12 : 0.3));
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.3);
  } catch {
    // sin audio: no pasa nada
  }
  navigator.vibrate?.(ok ? 60 : [80, 60, 80]);
}

export function BarcodeScanner({
  onCode,
  onClose,
  continuous = true,
  title = "Escanear código",
}: {
  onCode: (code: string) => ScanResult;
  onClose: () => void;
  continuous?: boolean;
  title?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  // Refs: la cámara no se reinicia aunque el componente padre vuelva a pintarse.
  const onCodeRef = useRef(onCode);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCodeRef.current = onCode;
    onCloseRef.current = onClose;
  });
  const [status, setStatus] = useState<"starting" | "ready" | "error">("starting");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; code: string } | null>(null);
  const [count, setCount] = useState(0);
  const [torch, setTorch] = useState<boolean | null>(null); // null = la cámara no tiene linterna

  const handle = useCallback(
    (raw: string) => {
      const code = raw.trim();
      if (!code) return;
      const now = Date.now();
      // Evita leer el mismo código varias veces seguidas mientras sigue frente a la cámara.
      if (code === last.current.code && now - last.current.at < 1800) return;
      if (now - last.current.at < 500) return;
      last.current = { code, at: now };
      const r = onCodeRef.current(code) ?? { ok: true, message: code };
      beep(r.ok);
      setResult({ ...r, code });
      if (r.ok) setCount((c) => c + 1);
      if (r.ok && !continuous) setTimeout(() => onCloseRef.current(), 250);
    },
    [continuous],
  );

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let zxingStop: (() => void) | undefined;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Este navegador no permite usar la cámara. Abre la app con Chrome o Safari actualizados.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (cancelled) return;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      const track = stream.getVideoTracks()[0];
      trackRef.current = track;
      const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      setStatus("ready");

      const Native = (window as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
      const supported = Native ? (await Native.getSupportedFormats()).filter((f) => FORMATS.includes(f)) : [];
      if (Native && supported.length) {
        const detector = new Native({ formats: supported });
        const tick = async () => {
          if (cancelled) return;
          try {
            if (video.readyState >= 2) {
              const codes = await detector.detect(video);
              if (codes[0]) handle(codes[0].rawValue);
            }
          } catch {
            // cuadro ilegible: seguimos
          }
          timer = setTimeout(tick, 120);
        };
        tick();
      } else {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const { BarcodeFormat, DecodeHintType } = await import("@zxing/library");
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.QR_CODE,
        ]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (cancelled) return;
        const controls = await reader.decodeFromVideoElement(video, (res) => {
          if (res) handle(res.getText());
        });
        zxingStop = () => controls.stop();
      }
    }

    start().catch((e: unknown) => {
      if (cancelled) return;
      const name = e instanceof DOMException ? e.name : "";
      setError(
        name === "NotAllowedError"
          ? "No diste permiso para usar la cámara. Toca el candado junto a la dirección y permite la cámara."
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "No se encontró una cámara en este dispositivo."
            : name === "NotReadableError"
              ? "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar."
              : e instanceof Error
                ? e.message
                : "No se pudo abrir la cámara.",
      );
      setStatus("error");
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      zxingStop?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [handle]);

  // Esc cierra
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", k);
    // Mientras el escáner está abierto la página de atrás no se desplaza.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, []);

  async function toggleTorch() {
    const t = trackRef.current;
    if (!t || torch === null) return;
    try {
      await t.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" playsInline muted />

        {/* Marco de lectura */}
        {status === "ready" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="relative h-[28vh] max-h-56 w-[82vw] max-w-md rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
              <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-2xl border-l-4 border-t-4 border-white" />
              <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-2xl border-r-4 border-t-4 border-white" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-2xl border-b-4 border-l-4 border-white" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-2xl border-b-4 border-r-4 border-white" />
              <span className="scan-line absolute inset-x-4 h-0.5 rounded bg-red-500 shadow-[0_0_12px_2px_rgba(239,68,68,0.8)]" />
            </div>
          </div>
        )}

        {status === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Abriendo la cámara…</div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 grid place-items-center p-6">
            <div className="max-w-sm rounded-2xl bg-white p-5 text-center text-slate-800">
              <TriangleAlert className="mx-auto mb-2 text-amber-500" size={28} />
              <p className="text-sm">{error}</p>
              <button className="btn mt-4 w-full" onClick={onClose}>Volver</button>
            </div>
          </div>
        )}

        {/* Barra superior */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2 font-semibold"><ScanLine size={20} /> {title}</div>
          <div className="flex gap-2">
            {torch !== null && (
              <button onClick={toggleTorch} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur" aria-label={torch ? "Apagar linterna" : "Encender linterna"}>
                {torch ? <FlashlightOff size={20} /> : <Flashlight size={20} />}
              </button>
            )}
            <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur" aria-label="Cerrar escáner">
              <X size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* Resultado y acciones */}
      <div className="space-y-3 bg-slate-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div aria-live="polite" className="min-h-[52px]">
          {result ? (
            <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${result.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}>
              {result.ok ? <Check size={20} className="shrink-0" /> : <TriangleAlert size={20} className="shrink-0" />}
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{result.message}</div>
                <div className="font-mono text-xs opacity-70">{result.code}</div>
              </div>
            </div>
          ) : (
            <p className="py-3 text-center text-sm text-white/60">Apunta al código de barras del producto</p>
          )}
        </div>
        {continuous && (
          <button className="btn w-full py-3 text-base" onClick={onClose}>
            Listo{count > 0 ? ` · ${count} ${count === 1 ? "producto agregado" : "productos agregados"}` : ""}
          </button>
        )}
      </div>
    </div>
  );
}

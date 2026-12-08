"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Flashlight, FlashlightOff, Repeat2, ScanLine, TriangleAlert, X } from "lucide-react";

// Lector de códigos de barras con la cámara del celular, en modo continuo.
// Usa el lector nativo del navegador (Chrome/Android) y, si no existe (iPhone), la librería ZXing.
//
// Reglas para escanear rápido y sin errores:
//  - Un código solo cuenta cuando "aparece": si sigue frente a la cámara no se vuelve a leer.
//  - Código distinto al anterior → se procesa solo.
//  - El mismo código otra vez → la pantalla de quien usa el escáner decide (en la caja pregunta "¿otra unidad?").

export type ScanFeedback = { ok: boolean; message: string; detail?: string };
export type ScanResult = void | ScanFeedback | { confirm: string; detail?: string; onConfirm: () => ScanFeedback | void };

type NativeDetector = { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type NativeDetectorCtor = {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"];
const GONE_MS = 1200; // si un código no se ve por este tiempo, la próxima lectura es una "nueva aparición"

let audioCtx: AudioContext | undefined;
export function beep(kind: "ok" | "warn" | "ask") {
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = kind === "ok" ? 1250 : kind === "ask" ? 880 : 380;
    g.gain.setValueAtTime(0.15, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (kind === "ok" ? 0.12 : 0.3));
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.3);
  } catch {
    // sin audio: no pasa nada
  }
  navigator.vibrate?.(kind === "ok" ? 60 : kind === "ask" ? [40, 40, 40] : [80, 60, 80]);
}

export function BarcodeScanner({
  onCode,
  onClose,
  continuous = true,
  title = "Escanear código",
  footer,
  doneLabel = "Listo",
  paused = false,
  overlay,
}: {
  onCode: (code: string, info: { repeat: boolean }) => ScanResult;
  onClose: () => void;
  continuous?: boolean;
  title?: string;
  footer?: ReactNode;
  doneLabel?: string;
  /** Mientras es true no se procesan lecturas (por ejemplo, con un formulario abierto encima). */
  paused?: boolean;
  /** Panel que se muestra sobre la cámara (formulario de alta rápida, etc.). */
  overlay?: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const seen = useRef(new Map<string, number>()); // código → última vez que se vio
  const lastAccepted = useRef<string | null>(null);
  const lastAt = useRef(0);
  const blocked = useRef(false);

  // Refs: la cámara no se reinicia aunque el componente padre vuelva a pintarse.
  const onCodeRef = useRef(onCode);
  const onCloseRef = useRef(onClose);
  const pausedRef = useRef(paused);
  useEffect(() => {
    onCodeRef.current = onCode;
    onCloseRef.current = onClose;
    pausedRef.current = paused;
  });

  const [status, setStatus] = useState<"starting" | "ready" | "error">("starting");
  const [error, setError] = useState("");
  const [result, setResult] = useState<(ScanFeedback & { code: string }) | null>(null);
  const [ask, setAsk] = useState<{ code: string; text: string; detail?: string; onConfirm: () => ScanFeedback | void } | null>(null);
  const [torch, setTorch] = useState<boolean | null>(null); // null = la cámara no tiene linterna

  const show = useCallback((r: ScanFeedback | void, code: string) => {
    const fb = r ?? { ok: true, message: code };
    beep(fb.ok ? "ok" : "warn");
    setResult({ ...fb, code });
    if (fb.ok) lastAccepted.current = code;
    if (fb.ok && !continuous) setTimeout(() => onCloseRef.current(), 250);
  }, [continuous]);

  const handle = useCallback(
    (raw: string) => {
      const code = raw.trim();
      if (!code) return;
      const now = Date.now();
      const prev = seen.current.get(code) ?? 0;
      seen.current.set(code, now);
      // Sigue frente a la cámara desde la lectura anterior: no es una nueva aparición.
      if (now - prev < GONE_MS) return;
      if (blocked.current || pausedRef.current) return;
      if (now - lastAt.current < 350) return;
      lastAt.current = now;

      const repeat = code === lastAccepted.current;
      const r = onCodeRef.current(code, { repeat });
      if (r && "confirm" in r) {
        blocked.current = true;
        beep("ask");
        setAsk({ code, text: r.confirm, detail: r.detail, onConfirm: r.onConfirm });
        return;
      }
      show(r, code);
    },
    [show],
  );

  function answer(yes: boolean) {
    if (!ask) return;
    if (yes) show(ask.onConfirm(), ask.code);
    else setResult({ ok: false, message: "No se agregó", detail: "Lectura repetida descartada", code: ask.code });
    // Lo que esté frente a la cámara ahora no cuenta como nueva lectura.
    seen.current.set(ask.code, Date.now());
    blocked.current = false;
    setAsk(null);
  }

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
              for (const c of codes) handle(c.rawValue);
            }
          } catch {
            // cuadro ilegible: seguimos
          }
          timer = setTimeout(tick, 100);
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
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100 });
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

  // Esc cierra; la página de atrás no se desplaza mientras está abierto.
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", k);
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

  const waiting = paused || !!ask;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" playsInline muted />

        {/* Marco de lectura */}
        {status === "ready" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className={`relative h-[24vh] max-h-52 w-[80vw] max-w-md rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition ${waiting ? "opacity-40" : ""}`}>
              <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-2xl border-l-4 border-t-4 border-white" />
              <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-2xl border-r-4 border-t-4 border-white" />
              <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-2xl border-b-4 border-l-4 border-white" />
              <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-2xl border-b-4 border-r-4 border-white" />
              {!waiting && <span className="scan-line absolute inset-x-4 h-0.5 rounded bg-red-500 shadow-[0_0_12px_2px_rgba(239,68,68,0.8)]" />}
            </div>
          </div>
        )}

        {status === "starting" && <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Abriendo la cámara…</div>}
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
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex min-w-0 items-center gap-2 font-semibold"><ScanLine size={20} className="shrink-0" /> <span className="truncate">{title}</span></div>
          <div className="flex shrink-0 gap-2">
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

        {/* Confirmación de lectura repetida */}
        {ask && (
          <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white p-4 text-slate-900 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700"><Repeat2 size={20} /></span>
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{ask.text}</p>
                {ask.detail && <p className="mt-0.5 text-sm text-slate-500">{ask.detail}</p>}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="btn-ghost py-3 text-base" onClick={() => answer(false)}>No, fue repetido</button>
              <button className="btn py-3 text-base" onClick={() => answer(true)} autoFocus>Sí, +1</button>
            </div>
          </div>
        )}

        {overlay}
      </div>

      {/* Resultado, resumen y salida */}
      <div className="space-y-3 bg-slate-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div aria-live="polite" className="min-h-[52px]">
          {result ? (
            <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${result.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-amber-500/15 text-amber-200"}`}>
              {result.ok ? <Check size={20} className="shrink-0" /> : <TriangleAlert size={20} className="shrink-0" />}
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{result.message}</div>
                <div className="truncate text-xs opacity-75">{result.detail ?? <span className="font-mono">{result.code}</span>}</div>
              </div>
            </div>
          ) : (
            <p className="py-3 text-center text-sm text-white/60">Apunta al código de barras · se agregan solos</p>
          )}
        </div>
        {footer}
        {continuous && (
          <button className="btn w-full py-3 text-base" onClick={onClose}>{doneLabel}</button>
        )}
      </div>
    </div>
  );
}

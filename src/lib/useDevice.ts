"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

// Capacidades del dispositivo (solo en el navegador; en el servidor devuelven false).
export function useHasCamera() {
  return useSyncExternalStore(noop, () => !!navigator.mediaDevices?.getUserMedia, () => false);
}

export function useIsTouch() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(pointer: coarse)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
}

export function useCanShare() {
  return useSyncExternalStore(noop, () => "share" in navigator, () => false);
}

"use client";

import type { ReactNode } from "react";

// Botón de envío que pide confirmación antes de una acción delicada.
export function ConfirmButton({ message, className, children, title }: { message: string; className?: string; children: ReactNode; title?: string }) {
  return (
    <button
      className={className}
      title={title}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

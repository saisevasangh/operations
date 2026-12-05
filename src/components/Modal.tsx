"use client";
import { useEffect, type ReactNode } from "react";

export function Modal({ title, sub, onClose, children, wide }: { title?: string; sub?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="ov on" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true">
      <div className="md" style={wide ? { width: "min(720px,100%)" } : undefined}>
        {title && <h3>{title}</h3>}
        {sub && <p>{sub}</p>}
        {children}
      </div>
    </div>
  );
}

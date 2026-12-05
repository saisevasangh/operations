"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/** Thin progress bar at the top of the screen: starts the moment an internal link is clicked, ends when the new page arrives. */
function Bar() {
  const path = usePathname();
  const sp = useSearchParams();
  const key = `${path}?${sp.toString()}`;
  const [state, setState] = useState<"idle" | "run" | "done">("idle");
  const first = useRef(true);
  const guard = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    clearTimeout(guard.current);
    setState("done");
    const t = setTimeout(() => setState("idle"), 450);
    return () => clearTimeout(t);
  }, [key]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/auth/")) return;
      if (u.pathname === location.pathname && u.search === location.search) return;
      setState("run");
      clearTimeout(guard.current);
      guard.current = setTimeout(() => setState("idle"), 12000); // never leave the bar stuck
    };
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clearTimeout(guard.current); };
  }, []);

  return <div className={"np " + state} aria-hidden="true" />;
}

export function NavProgress() {
  return <Suspense fallback={null}><Bar /></Suspense>;
}

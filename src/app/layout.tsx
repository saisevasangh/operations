import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";

export const metadata: Metadata = { title: { default: "Sai Seva Sangh · Operations", template: "%s · Sai Seva Sangh" }, applicationName: "Sai Seva Sangh", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#ef8f1f", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&display=swap" />
      </head>
      <body suppressHydrationWarning><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}

import Image from "next/image";
import { BookForm } from "./BookForm";
export const metadata = { title: "Book a donor visit" };
export default function Book() {
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <div className="card" style={{ width: "min(480px,100%)", padding: 24 }}>
        <Image src="/logo.webp" alt="Sai Seva Sangh" width={130} height={58} style={{ display: "block", margin: "0 auto 8px", height: "auto" }} priority />
        <h1 style={{ fontSize: 18, textAlign: "center", margin: "0 0 4px" }}>Book your visit</h1>
        <p style={{ textAlign: "center", color: "var(--dim)", fontSize: 13, margin: "0 0 16px" }}>Choose a day and a free time slot. We will be glad to host you.</p>
        <BookForm />
      </div>
    </div>
  );
}

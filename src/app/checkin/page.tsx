import Image from "next/image";
import { CheckinForm } from "./CheckinForm";
export const metadata = { title: "Visitor check-in" };
export default function Checkin() {
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <div className="card" style={{ width: "min(440px,100%)", padding: 24 }}>
        <Image src="/logo.webp" alt="Sai Seva Sangh" width={130} height={58} style={{ display: "block", margin: "0 auto 8px", height: "auto" }} priority />
        <h1 style={{ fontSize: 18, textAlign: "center", margin: "0 0 16px" }}>Welcome! Please check in</h1>
        <CheckinForm />
      </div>
    </div>
  );
}

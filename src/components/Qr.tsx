import QRCode from "qrcode";

/** Server-rendered SVG QR (no client JS). */
export async function Qr({ text, size = 160 }: { text: string; size?: number }) {
  const svg = await QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", width: size });
  return <div style={{ width: size, height: size, background: "#fff", borderRadius: 8, overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR code" />;
}

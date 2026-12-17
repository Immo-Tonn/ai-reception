import { ImageResponse } from "next/og";

export const alt = "LiveTermin – Online-Terminbuchung";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture shown when the site's link is shared. */
export default function OpengraphImage() {
  // The first screen's four blooms (MeshBackground) on warm paper.
  const blooms = [
    "radial-gradient(circle at 20% 22%, rgba(31,158,115,0.4), rgba(31,158,115,0) 55%)",
    "radial-gradient(circle at 82% 16%, rgba(58,102,224,0.34), rgba(58,102,224,0) 55%)",
    "radial-gradient(circle at 82% 86%, rgba(111,97,214,0.38), rgba(111,97,214,0) 55%)",
    "radial-gradient(circle at 16% 86%, rgba(217,122,63,0.32), rgba(217,122,63,0) 55%)",
  ].join(", ");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "#f6f5f2", backgroundImage: blooms, color: "#232838", textAlign: "center" }}>
        <div style={{ fontSize: 28, fontWeight: 500, letterSpacing: 4, color: "#6e6e6e" }}>LIVETERMIN</div>
        <div style={{ marginTop: 32, maxWidth: 900, display: "flex", justifyContent: "center", fontSize: 80, fontWeight: 700, letterSpacing: -2, lineHeight: 1.15 }}>Online-Terminbuchung für Dienstleister</div>
        <div style={{ marginTop: 32, fontSize: 32, color: "#6e6e6e" }}>Termine, Kunden und Kalender an einem Ort.</div>
        <div style={{ marginTop: 48, fontSize: 26, color: "#232838" }}>livetermin.de</div>
      </div>
    ),
    size,
  );
}

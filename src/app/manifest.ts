import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Sai Seva Sangh · Operations", short_name: "Seva", start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ef8f1f", icons: [{ src: "/logo.webp", sizes: "112x50", type: "image/webp" }] };
}

import type { MetadataRoute } from "next";
import { DONIVERSE_NAME, DONIVERSE_TAGLINE } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: DONIVERSE_NAME,
    short_name: DONIVERSE_NAME,
    description: DONIVERSE_TAGLINE,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#edf2ed",
    theme_color: "#174d31",
    orientation: "portrait-primary",
    categories: ["education", "navigation", "social"],
    lang: "en",
    icons: [
      {
        src: "/icon-192?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

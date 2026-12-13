import type { MetadataRoute } from "next";

/** Lets a phone add the app to its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Maintain", short_name: "Maintain", start_url: "/", display: "standalone", background_color: "#08090a", theme_color: "#08090a", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}

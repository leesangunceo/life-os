import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "./",
  plugins: [
    tailwind(),
    VitePWA({
      manifest: {
        name: "LIFE OS",
        short_name: "LIFE OS",
        description: "Make today count.",
        display: "standalone",
        start_url: "./",
        scope: "./",
        theme_color: "#101010",
        background_color: "#101010",
        icons: [192, 512, 512].map((s, i) => ({
          src: s + ".png",
          sizes: s + "x" + s,
          type: "image/png",
          purpose: i === 2 ? "maskable" : "any",
        })),
      },
      workbox: { globPatterns: ["**/*.{js,css,html,png,webmanifest}"] },
    }),
  ],
});

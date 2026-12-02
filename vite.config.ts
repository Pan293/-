import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PWA（仅 Web 部署使用；Tauri 内通过 isTauri() 守卫不注册 SW）
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.png", "icon.svg", "icon-192.png", "icon-512.png"],
      manifest: {
        name: "轻学英语 - 英语学习与记忆",
        short_name: "轻学英语",
        description: "轻学英语 · 本地优先的英语学习与间隔重复客户端（基于 Reciter 二次开发）",
        theme_color: "#0a0a0a",
        background_color: "#0a0a0a",
        display: "standalone",
        start_url: ".",
        icons: [
          { src: "icon.png", sizes: "any", type: "image/png" },
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,wasm}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  // 构建目标设为 esnext，压缩改用 terser：
  // 某些 Windows 环境下 esbuild 的临时文件会被安全软件锁住，导致 vite:esbuild-transpile 报
  // "Access is denied"。terser 是纯 JS 实现，不落临时文件，构建更稳定。
  build: {
    target: "esnext",
    minify: "terser",
    terserOptions: {
      format: { comments: false },
    },
  },
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  clearScreen: false,
  server: {
    port: 14210,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 14211,
        }
      : undefined,
    watch: {
      // tell Vite to ignore watching `src-tauri`, `worker`, `.install`
      ignored: ["**/src-tauri/**", "**/worker/**", "**/.install/**"],
    },
  },
});

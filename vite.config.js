import { defineConfig, loadEnv } from "vite";
import path from "node:path";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    root: "web",
    envDir: false,
    build: {
      outDir: "../dist",
      emptyOutDir: true,
      rollupOptions: {
        output: {
          manualChunks: {
            graph: ["@xyflow/react"],
            validation: ["zod"],
            react: ["react", "react-dom/client"],
          },
        },
      },
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": "http://127.0.0.1:" + (process.env.PORT || env.PORT || 4000),
      },
      fs: {
        allow: [
          path.resolve("web"),
          path.resolve("node_modules"),
          path.resolve("shared"),
        ],
      },
    },
  };
});

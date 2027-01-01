import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  // A development shell can otherwise ship React's debug runtime.
  if (command === "build" && mode === "production")
    process.env.NODE_ENV = "production";
  return {
    plugins: [react()],
    build: {
      rollupOptions: {
        output: { manualChunks: { react: ["react", "react-dom/client"] } },
      },
    },
  };
});

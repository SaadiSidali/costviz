import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode, isSsrBuild }) => {
  // A development shell can otherwise ship React's debug runtime.
  if (command === "build" && (mode === "production" || mode === "cloud"))
    process.env.NODE_ENV = "production";
  return {
    plugins: [react()],
    build: {
      rollupOptions: isSsrBuild ? {} : {
        output: { manualChunks: { react: ["react", "react-dom/client"] } },
      },
    },
  };
});

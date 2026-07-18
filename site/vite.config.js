import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = import.meta.dirname;

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, "index.html"),
        docs: resolve(root, "docs/index.html"),
        configReview: resolve(root, "config-review/index.html"),
        githubAction: resolve(root, "github-action/index.html"),
        nearAgents: resolve(root, "near-agents/index.html"),
        progress: resolve(root, "progress/index.html")
      }
    }
  }
});

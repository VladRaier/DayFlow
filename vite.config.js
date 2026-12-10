import { newsTopics } from "./src/features/news/news-topics.ts";
import { Readable } from "node:stream";

const newsProxy = {
  [`^/api/news/(${newsTopics.map(({ hub }) => hub).join("|")})$`]: {
    target: "https://habr.com",
    changeOrigin: true,
    rewrite: (path) => path.replace("/api/news/", "/ru/rss/hubs/") + "/articles/all/?fl=ru",
  },
};

const coverHosts = new Set(["habrastorage.org", "www.habrastorage.org", "habr.com"]);
const coverTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);

function newsCoverProxy(server) {
  server.middlewares.use("/api/news-cover", async (request, response) => {
    try {
      if (request.method !== "GET") throw new Error("Expected GET");
      const params = new URL(request.url, "http://localhost").searchParams;
      const cover = new URL(params.get("url") ?? "");
      if (cover.protocol !== "https:" || !coverHosts.has(cover.host) || cover.username || cover.password) {
        throw new Error("Unsupported cover origin");
      }

      const remote = await fetch(cover, {
        signal: AbortSignal.timeout(7000),
        redirect: "error",
        headers: { Accept: "image/png,image/jpeg,image/webp,image/gif,image/avif" },
      });
      const type = remote.headers.get("content-type")?.split(";")[0];
      if (!remote.ok || !remote.body || !coverTypes.has(type)) {
        await remote.body?.cancel();
        throw new Error("Unavailable cover");
      }
      response.setHeader("Content-Type", type);
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "public, max-age=3600");
      const body = Readable.fromWeb(remote.body);
      response.once("close", () => body.destroy());
      body.on("error", () => response.destroy());
      body.pipe(response);
    } catch {
      response.writeHead(404).end();
    }
  });
}

export default {
  plugins: [{ name: "dayflow-news-covers", configureServer: newsCoverProxy, configurePreviewServer: newsCoverProxy }],
  server: { host: "127.0.0.1", proxy: newsProxy },
  preview: { host: "127.0.0.1", proxy: newsProxy },
  esbuild: { jsx: "automatic" },
};

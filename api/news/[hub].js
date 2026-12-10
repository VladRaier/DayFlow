const ALLOWED_HUBS = new Set([
  "design",
  "popular_science",
  "programming",
  "artificial_intelligence",
  "astronomy",
  "space",
  "gadgets",
]);

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const hub = Array.isArray(req.query.hub) ? req.query.hub[0] : req.query.hub;
  if (typeof hub !== "string" || !ALLOWED_HUBS.has(hub)) {
    return res.status(404).json({ error: "Unknown news topic" });
  }

  try {
    const upstream = await fetch(
      `https://habr.com/ru/rss/hubs/${encodeURIComponent(hub)}/articles/all/?fl=ru`,
      {
        headers: { Accept: "application/rss+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      },
    );

    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({ error: "News source unavailable" });
    }

    const xml = await upstream.text();
    if (Buffer.byteLength(xml, "utf8") > 2 * 1024 * 1024) {
      return res.status(502).json({ error: "News feed is too large" });
    }

    res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(xml);
  } catch {
    return res.status(502).json({ error: "Could not load news feed" });
  }
}

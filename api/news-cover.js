const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_BYTES = 8 * 1024 * 1024;

function isAllowedHost(hostname) {
  return hostname === "habr.com"
    || hostname.endsWith(".habr.com")
    || hostname === "habrastorage.org"
    || hostname.endsWith(".habrastorage.org");
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const rawUrl = Array.isArray(req.query.url) ? req.query.url[0] : req.query.url;
  if (typeof rawUrl !== "string" || rawUrl.length > 2048) {
    return res.status(400).json({ error: "A valid image URL is required" });
  }

  let imageUrl;
  try {
    imageUrl = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: "Invalid image URL" });
  }

  if (
    imageUrl.protocol !== "https:"
    || !isAllowedHost(imageUrl.hostname)
    || imageUrl.username
    || imageUrl.password
    || imageUrl.port
  ) {
    return res.status(400).json({ error: "Unsupported image source" });
  }

  try {
    const upstream = await fetch(imageUrl, {
      headers: { Accept: [...ALLOWED_TYPES].join(",") },
      signal: AbortSignal.timeout(7000),
      redirect: "error",
    });

    const contentType = upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const declaredLength = Number(upstream.headers.get("content-length") || 0);
    if (!upstream.ok || !upstream.body || !ALLOWED_TYPES.has(contentType)) {
      await upstream.body?.cancel();
      return res.status(404).end();
    }
    if (declaredLength > MAX_BYTES) {
      await upstream.body.cancel();
      return res.status(413).end();
    }

    const reader = upstream.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return res.status(413).end();
      }
      chunks.push(Buffer.from(value));
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", total);
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(Buffer.concat(chunks, total));
  } catch {
    return res.status(404).end();
  }
}

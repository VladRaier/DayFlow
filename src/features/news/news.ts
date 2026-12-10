import { newsTopics } from "./news-topics";

export type NewsItem = { id: string; topic: number; title: string; url?: string; published?: Date; image?: string };
export type NewsLikes = Record<string, number>;

export function migrateLikes(stored: NewsLikes | number[]): NewsLikes {
  if (!Array.isArray(stored)) return stored;
  return Object.fromEntries(stored.map((topic) => [`legacy:${topic}`, topic]));
}

export function topicScores(count: number, likes: NewsLikes, dislikes: NewsLikes, bookmarks: NewsLikes = {}) {
  const scores = Array<number>(count).fill(10);
  for (const topic of Object.values(likes)) if (topic in scores) scores[topic] += 3;
  for (const topic of Object.values(bookmarks)) if (topic in scores) scores[topic] += 2;
  for (const topic of Object.values(dislikes)) if (topic in scores) scores[topic] -= 5;
  return scores.map((score) => Math.max(0, score) / 10);
}

export function recommendNews(items: NewsItem[], scores: number[], dislikes: NewsLikes = {}): NewsItem[] {
  const eligible = items.filter(({ topic }) => scores[topic] > 0);
  const candidates = eligible.length ? eligible : items;
  const unique = candidates.filter((item, index) => candidates.findIndex(({ id }) => id === item.id) === index);
  unique.sort((a, b) =>
    Number(Object.hasOwn(dislikes, a.id)) - Number(Object.hasOwn(dislikes, b.id)) ||
    scores[b.topic] - scores[a.topic] ||
    (b.published?.getTime() ?? 0) - (a.published?.getTime() ?? 0),
  );
  if (!eligible.length) return unique.slice(0, 1);
  const firstByTopic = new Set(
    scores.map((_, topic) => unique.find((item) => item.topic === topic)?.id),
  );
  const extra = unique.find((item) => !firstByTopic.has(item.id));
  return unique.filter((item) => firstByTopic.has(item.id) || item === extra);
}

function articleImage(item: Element, articleUrl: string) {
  const media = Array.from(item.getElementsByTagNameNS("http://search.yahoo.com/mrss/", "*"))
    .filter((element) => element.localName === "thumbnail" || element.getAttribute("medium") === "image" || element.getAttribute("type")?.startsWith("image/"));
  const enclosures = Array.from(item.querySelectorAll('enclosure[type^="image/"]'));
  const snippet = document.createElement("template");
  const content = item.getElementsByTagNameNS("http://purl.org/rss/1.0/modules/content/", "encoded")[0];
  snippet.innerHTML = (content ?? item.querySelector("description"))?.textContent ?? "";
  const images = Array.from(snippet.content.querySelectorAll("img"), (image) =>
    image.getAttribute("data-src") || image.getAttribute("src"),
  );
  const sources = [...media, ...enclosures].map((element) => element.getAttribute("url"));
  for (const source of [...sources, ...images]) {
    if (!source) continue;
    try {
      const url = new URL(source, articleUrl);
      if (url.protocol === "https:" && /(^|\.)(habr\.com|habrastorage\.org)$/.test(url.hostname)) return url.href;
    } catch {
      continue;
    }
  }
}

export async function fetchNews(selectedTopics: number[], signal: AbortSignal): Promise<NewsItem[]> {
  const feeds = await Promise.all(selectedTopics.map(async (topic) => {
    const { hub, demo } = newsTopics[topic];
    const fallback = [{ id: `demo:${topic}`, topic, title: demo.ru }];
    try {
      const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
      const response = await fetch(`/api/news/${hub}`, { signal: requestSignal, cache: "no-cache" });
      if (!response.ok) return fallback;
      const feed = new DOMParser().parseFromString(await response.text(), "application/xml");
      const items: NewsItem[] = [];
      for (const item of feed.querySelectorAll("channel > item")) {
        const title = item.querySelector("title")?.textContent?.trim();
        const url = item.querySelector("link")?.textContent?.trim();
        if (!title || !url || !url.startsWith("https://habr.com/")) continue;
        const path = new URL(url).pathname.replace(/\/$/, "");
        const id = "habr:" + (path.match(/\/(articles|news)\/\d+$/)?.[0] ?? path);
        const published = new Date(item.querySelector("pubDate")?.textContent ?? "");
        items.push({
          id, topic, title, url,
          image: articleImage(item, url),
          published: Number.isNaN(published.getTime()) ? undefined : published,
        });
        if (items.length === 5) break;
      }
      if (items.length) return items;
    } catch {
      if (signal.aborted) signal.throwIfAborted();
    }
    return fallback;
  }));
  return feeds.flat();
}

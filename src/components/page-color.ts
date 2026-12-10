type Color = [red: number, green: number, blue: number, alpha: number];
type Point = { x: number; y: number };
type Area = Point & { width: number; height: number };

const transparent: Color = [0, 0, 0, 0];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function composite(front: Color, back: Color): Color {
  const foreground = front[3];
  const background = back[3] * (1 - foreground);
  const alpha = foreground + background;
  if (!alpha) return transparent;
  return [
    (front[0] * foreground + back[0] * background) / alpha,
    (front[1] * foreground + back[1] * background) / alpha,
    (front[2] * foreground + back[2] * background) / alpha,
    alpha,
  ];
}

// Split CSS layers and stops while keeping functional colours intact.
function splitLayers(value: string) {
  const layers: string[] = [];
  let start = 0;
  let depth = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (character === "(") depth++;
    if (character === ")") depth--;
    if (character !== "," || depth !== 0) continue;
    layers.push(value.slice(start, index).trim());
    start = index + 1;
  }
  layers.push(value.slice(start).trim());
  return layers;
}

function gradientPosition(kind: string, parts: string[], area: Area, point: Point) {
  const x = point.x - area.x;
  const y = point.y - area.y;
  if (!area.width || !area.height) return null;
  if (kind === "radial") {
    const shape = parts.shift() ?? "";
    const ellipse = /^(?:ellipse )?([\d.]+)% ([\d.]+)% at ([\d.]+)% ([\d.]+)%$/.exec(shape);
    if (ellipse) {
      const [, rx, ry, cx, cy] = ellipse.map(Number);
      return Math.hypot((x / area.width * 100 - cx) / rx, (y / area.height * 100 - cy) / ry);
    }
    const circle = /^circle(?: farthest-corner)? at ([\d.]+)% ([\d.]+)%$/.exec(shape);
    if (!circle) return null;
    const cx = Number(circle[1]) * area.width / 100;
    const cy = Number(circle[2]) * area.height / 100;
    const radius = Math.hypot(Math.max(cx, area.width - cx), Math.max(cy, area.height - cy));
    return Math.hypot(x - cx, y - cy) / radius;
  }

  const angle = /^(-?[\d.]+)deg$/.exec(parts[0]);
  const directions: Record<string, number | undefined> = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270 };
  const direction = directions[parts[0]];
  if (angle || direction !== undefined) parts.shift();
  const radians = (angle ? Number(angle[1]) : direction ?? 180) * Math.PI / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const length = Math.abs(dx * area.width) + Math.abs(dy * area.height);
  return 0.5 + (dx * (x - area.width / 2) + dy * (y - area.height / 2)) / length;
}

function interpolate(front: Color, back: Color, fraction: number): Color {
  const a = front[3] * fraction;
  const b = back[3] * (1 - fraction);
  const alpha = a + b;
  if (!alpha) return transparent;
  return [
    (front[0] * a + back[0] * b) / alpha,
    (front[1] * a + back[1] * b) / alpha,
    (front[2] * a + back[2] * b) / alpha,
    alpha,
  ];
}

function positionOffset(value: string, free: number) {
  if (value === "left" || value === "top") return 0;
  if (value === "right" || value === "bottom") return free;
  if (value.endsWith("%")) return free * parseFloat(value) / 100;
  if (value.endsWith("px")) return parseFloat(value);
  return free / 2;
}

export function createPageColorReader(page: HTMLElement, onImageReady: () => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const imageCanvas = document.createElement("canvas");
  imageCanvas.width = imageCanvas.height = 1;
  const imageContext = imageCanvas.getContext("2d", { willReadFrequently: true });
  const images = new Map<string, HTMLImageElement | null>();
  const cache = new Map<string, Color>();

  function readColor(value: string): Color {
    if (!context || !value || value === "transparent") return transparent;
    const cached = cache.get(value);
    if (cached) return cached;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "transparent";
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    const color: Color = [r, g, b, a / 255];
    cache.set(value, color);
    return color;
  }

  function readGradient(layer: string, area: Area, point: Point): Color {
    const match = /^(linear|radial)-gradient\((.*)\)$/.exec(layer);
    if (!match) return transparent;
    const parts = splitLayers(match[2]);
    const position = gradientPosition(match[1], parts, area, point);
    if (position === null || parts.length < 2) return transparent;
    const stops = parts.map((part, index) => {
      const offset = /\s+(-?[\d.]+)%$/.exec(part);
      return {
        color: readColor(offset ? part.slice(0, offset.index) : part),
        offset: offset ? Number(offset[1]) / 100 : index / (parts.length - 1),
      };
    });
    const next = stops.findIndex((stop) => stop.offset >= position);
    if (next === -1) return stops[stops.length - 1].color;
    if (next === 0) return stops[0].color;
    const before = stops[next - 1];
    const after = stops[next];
    return interpolate(after.color, before.color, clamp((position - before.offset) / (after.offset - before.offset)));
  }

  const viewport = (): Area => ({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight });

  function loadImage(source: string) {
    if (images.has(source)) return images.get(source);
    const url = new URL(source, location.href);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    images.set(source, null);
    image.onload = () => {
      images.set(source, image);
      onImageReady();
    };
    image.onerror = () => {
      if (url.origin !== location.origin && image.src === url.href) {
        image.src = "/api/news-cover?url=" + encodeURIComponent(url.href);
      }
    };
    image.src = url.href;
    return null;
  }

  function readImage(source: string, area: Area, point: Point, position: string): Color | null {
    const image = loadImage(source);
    if (!image || !imageContext || !image.naturalWidth || !image.naturalHeight) return null;
    const scale = Math.max(area.width / image.naturalWidth, area.height / image.naturalHeight);
    const [horizontal = "50%", vertical = "50%"] = position.split(/\s+/);
    const x = (point.x - area.x - positionOffset(horizontal, area.width - image.naturalWidth * scale)) / scale;
    const y = (point.y - area.y - positionOffset(vertical, area.height - image.naturalHeight * scale)) / scale;
    imageContext.clearRect(0, 0, 1, 1);
    const pixelX = Math.max(0, Math.min(image.naturalWidth - 1, Math.floor(x)));
    const pixelY = Math.max(0, Math.min(image.naturalHeight - 1, Math.floor(y)));
    imageContext.drawImage(image, pixelX, pixelY, 1, 1, 0, 0, 1, 1);
    const [r, g, b, a] = imageContext.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  }

  function skyLayer(header: Element, point: Point): Color | null {
    const sky = header.querySelector(".sky-details");
    if (!sky) return transparent;
    const bounds = sky.getBoundingClientRect();
    if (point.x < bounds.left || point.x >= bounds.right || point.y < bounds.top || point.y >= bounds.bottom) {
      return transparent;
    }
    const style = getComputedStyle(sky);
    const source = /^url\(["']?(.*?)["']?\)$/.exec(style.backgroundImage)?.[1];
    if (!source) return transparent;
    const maskStop = /([\d.]+)%\)$/.exec(style.maskImage);
    const fade = maskStop ? clamp((point.x - bounds.left) / (bounds.width * Number(maskStop[1]) / 100)) : 1;
    if (fade === 0) return transparent;
    const pixel = readImage(source, bounds, point, style.backgroundPosition);
    return pixel ? [pixel[0], pixel[1], pixel[2], pixel[3] * fade * Number(style.opacity)] : null;
  }

  function background(style: CSSStyleDeclaration, area: Area, point: Point, base: Color): Color {
    let result = composite(readColor(style.backgroundColor), base);
    const imageArea = style.backgroundAttachment === "fixed" ? viewport() : area;
    for (const layer of splitLayers(style.backgroundImage).reverse()) {
      result = composite(readGradient(layer, imageArea, point), result);
    }
    return result;
  }

  return (point: Point) => {
    const layers: Element[] = [];
    for (let element: Element | null = document.elementFromPoint(point.x, point.y); element && element !== page; element = element.parentElement) {
      layers.push(element);
    }
    let result = background(getComputedStyle(page), viewport(), point, [255, 255, 255, 1]);
    for (const glow of page.querySelectorAll(":scope > .page-glow")) {
      result = background(getComputedStyle(glow), glow.getBoundingClientRect(), point, result);
    }
    for (const element of layers.reverse()) {
      const style = getComputedStyle(element);
      if (element === document.body || element === document.documentElement) continue;
      const bounds = element.getBoundingClientRect();
      result = background(style, bounds, point, result);
      const pixel = element.matches("header") ? skyLayer(element, point)
        : element instanceof HTMLImageElement && element.currentSrc && element.complete && element.naturalWidth
          ? readImage(element.currentSrc, bounds, point, style.objectPosition)
          : transparent;
      if (!pixel) return null;
      result = composite(pixel, result);
    }
    return "#" + result.slice(0, 3).map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("");
  };
}

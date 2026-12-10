import { useState, type PointerEvent } from "react";
import { useLanguage } from "../i18n";

function fromHex(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  const sector = !range ? 0
    : v === r ? (g - b) / range
      : v === g ? 2 + (b - r) / range
        : 4 + (r - g) / range;
  return { h: (sector * 60 + 360) % 360, s: v ? range / v : 0, v };
}

function toHex(h: number, s: number, v: number) {
  const chroma = v * s;
  const sector = h / 60;
  const secondary = chroma * (1 - Math.abs(sector % 2 - 1));
  const channels = [
    [chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary],
    [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary],
  ][Math.floor(sector) % 6];
  return "#" + channels.map((channel) =>
    Math.round((channel + v - chroma) * 255).toString(16).padStart(2, "0"),
  ).join("");
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function AccentPicker({ label, value, onChange, onSample }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSample: () => void;
}) {
  const { t } = useLanguage();
  const [hue, setHue] = useState<{ color: string; angle: number } | null>(null);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const hsv = fromHex(value);
  const angle = hue?.color === value ? hue.angle : hsv.h;
  const draft = hexDraft ?? value.toUpperCase();
  const validHex = /^#?[a-f\d]{6}$/i.test(draft);

  function apply(h: number, s: number, v: number) {
    const color = toHex(h, s, v);
    setHue({ color, angle: h });
    onChange(color);
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    apply(angle, clamp((event.clientX - bounds.left) / bounds.width),
      1 - clamp((event.clientY - bounds.top) / bounds.height));
  }

  function submitHex() {
    if (hexDraft === null) return;
    if (validHex) {
      const color = "#" + draft.replace("#", "").toLowerCase();
      setHue(null);
      onChange(color);
    }
    setHexDraft(null);
  }

  return (
    <details className="accent-setting settings-disclosure" name="color-settings">
      <summary>
        <span>{label} <small>{value.toUpperCase()}</small></span>
        <span className="accent-swatch" style={{ backgroundColor: value }} aria-hidden="true"></span>
      </summary>
      <div className="accent-controls">
        <div className="accent-field" style={{ backgroundColor: `hsl(${angle} 100% 50%)` }}
          role="group" tabIndex={0} aria-label={t("paletteHelp")}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            point(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event);
          }}
          onKeyDown={(event) => {
            const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
            const dy = Number(event.key === "ArrowUp") - Number(event.key === "ArrowDown");
            if (!dx && !dy) return;
            event.preventDefault();
            apply(angle, clamp(hsv.s + dx * 0.03), clamp(hsv.v + dy * 0.03));
          }}>
          <span className="accent-marker" aria-hidden="true"
            style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: value }}></span>
        </div>
        <input type="range" className="accent-hue" aria-label={t("hue")} min={0} max={359} step={1}
          value={Math.round(angle) % 360} onChange={(event) => apply(Number(event.currentTarget.value), hsv.s, hsv.v)} />
        <div className="accent-hex-row">
          <label className="accent-hex">HEX
            <input type="text" maxLength={7} spellCheck={false} aria-invalid={!validHex}
              value={draft} onChange={(event) => setHexDraft(event.currentTarget.value)}
              onBlur={submitHex} onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submitHex();
                }
              }} />
          </label>
          <button type="button" className="accent-eyedropper"
            aria-label={t("sampleColor")} title={t("sampleColor")}
            onClick={() => {
              setHexDraft(null);
              setHue(null);
              onSample();
            }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m11 7 6 6M13 8l4.6-4.6a2.1 2.1 0 0 1 3 3L16 11M12 8l-8 8v4h4l8-8M4 20l-2 2" />
            </svg>
          </button>
        </div>
      </div>
    </details>
  );
}

import { useEffect, useEffectEvent, useRef } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../i18n";
import { createPageColorReader } from "./page-color";

export function PageEyedropper({ onPreview, onFinish }: {
  onPreview: (color: string | null) => void;
  onFinish: (color?: string) => void;
}) {
  const { t } = useLanguage();
  const cursor = useRef<HTMLSpanElement>(null);
  const preview = useEffectEvent(onPreview);
  const finish = useEffectEvent(onFinish);

  useEffect(() => {
    const page = document.getElementById("dayflow-content");
    const marker = cursor.current;
    if (!page || !marker) return;
    let frame = 0;
    let lastColor: string | null = null;
    let pointer: MouseEvent | null = null;
    const listeners = new AbortController();
    const readColor = createPageColorReader(page, () => {
      if (!listeners.signal.aborted && pointer) schedulePreview(pointer);
    });

    const read = (event: MouseEvent) => {
      const { clientX: x, clientY: y } = event;
      page.setAttribute("data-reading-color", "");
      try {
        return readColor({ x, y });
      } finally {
        page.removeAttribute("data-reading-color");
      }
    };

    const schedulePreview = (event: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const color = read(event);
        marker.style.setProperty("--sample-color", color ?? "transparent");
        if (color === lastColor) return;
        lastColor = color;
        preview(color);
      });
    };

    const move = (event: PointerEvent) => {
      event.stopPropagation();
      pointer = event;
      marker.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      marker.hidden = false;
      schedulePreview(event);
    };

    function stop(event: Event) {
      event.preventDefault();
      event.stopPropagation();
    }

    function pick(event: MouseEvent) {
      stop(event);
      if (event.button !== 0) return;
      const color = read(event);
      if (color) finish(color);
    }

    function key(event: KeyboardEvent) {
      if (!["Escape", "Enter", " ", "Tab"].includes(event.key)) return;
      stop(event);
      if (event.key === "Escape") finish();
      else if ((event.key === "Enter" || event.key === " ") && lastColor) finish(lastColor);
    }

    const cancel = () => finish();
    const options = { capture: true, signal: listeners.signal };
    document.addEventListener("pointermove", move, options);
    document.addEventListener("pointerdown", stop, options);
    document.addEventListener("pointerup", stop, options);
    document.addEventListener("click", pick, options);
    document.addEventListener("keydown", key, options);
    window.addEventListener("blur", cancel, options);
    return () => {
      listeners.abort();
      cancelAnimationFrame(frame);
    };
  }, []);

  return createPortal(
    <>
      <span ref={cursor} className="page-eyedropper-cursor" aria-hidden="true" hidden />
      <span role="status" className="page-eyedropper-instructions">{t("sampleColorInstructions")}</span>
    </>,
    document.body,
  );
}

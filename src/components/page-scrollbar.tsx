import { useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../i18n";

export function PageScrollbar() {
  const { t } = useLanguage();
  const [scroll, setScroll] = useState({ top: 0, viewport: 0, max: 0 });
  const drag = useRef({ pointerY: 0, scrollTop: 0 });

  useLayoutEffect(() => {
    function measure() {
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
      const max = Math.max(0, scrollHeight - clientHeight);
      setScroll({ top: Math.min(max, Math.max(0, scrollTop)), viewport: clientHeight, max });
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    };
  }, []);

  if (!scroll.max) return null;

  const trackHeight = scroll.viewport - 4;
  const thumbHeight = Math.min(300, trackHeight - 32);
  if (thumbHeight <= 0) return null;

  const travel = trackHeight - thumbHeight;

  return (
    <div
      className="page-scroll-thumb"
      role="scrollbar"
      aria-label={t("pageScrollbar")}
      aria-controls="dayflow-content"
      aria-valuemax={scroll.max}
      aria-valuenow={Math.round(scroll.top)}
      tabIndex={0}
      style={{ height: thumbHeight, translate: `0 ${travel * scroll.top / scroll.max}px` }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag.current = { pointerY: event.clientY, scrollTop: scroll.top };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const distance = event.clientY - drag.current.pointerY;
        window.scrollTo({ top: drag.current.scrollTop + distance * scroll.max / travel, behavior: "instant" });
      }}
      onKeyDown={(event) => {
        const positions: Record<string, number> = {
          ArrowUp: scroll.top - 40,
          ArrowDown: scroll.top + 40,
          PageUp: scroll.top - scroll.viewport,
          PageDown: scroll.top + scroll.viewport,
          Home: 0,
          End: scroll.max,
        };
        if (!Object.hasOwn(positions, event.key)) return;
        event.preventDefault();
        window.scrollTo({ top: positions[event.key], behavior: "instant" });
      }}
    />
  );
}

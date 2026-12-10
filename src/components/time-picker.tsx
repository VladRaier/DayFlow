import { useId, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useLanguage } from "../i18n";

const timeValues = Array.from({ length: 60 }, (_, value) => String(value).padStart(2, "0"));
const hourValues = timeValues.slice(0, 24);
const clockTimePattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
const clockTime = new RegExp(`^${clockTimePattern}$`);
export const isClockTime = (value: string) => clockTime.test(value);

function TimeWheel({ label, parts, value, onChange }: {
  label: string;
  parts: string[];
  value: string;
  onChange: (next: string) => void;
}) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const initialValue = useRef(value);
  const pendingIndex = useRef<number | null>(null);
  const change = useRef(onChange);
  const motion = useRef({ frame: 0, position: 0, velocity: 0, last: 0 });
  const count = parts.length;
  const middle = count * 2;
  const normalize = (index: number) => ((index % count) + count) % count;

  useLayoutEffect(() => {
    change.current = onChange;
  }, [onChange]);

  function scrollToIndex(list: HTMLDivElement, rowHeight: number, index: number) {
    if (pendingIndex.current === index) return;
    pendingIndex.current = index;
    change.current(parts[normalize(index)]);
    const state = motion.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      delete list.dataset.rolling;
      list.scrollTop = index * rowHeight;
      return;
    }
    if (state.frame) return;
    state.position = list.scrollTop;
    state.velocity = 0;
    state.last = performance.now();
    list.dataset.rolling = "true";

    function advance(now: number) {
      const target = (pendingIndex.current ?? index) * rowHeight;
      const seconds = Math.min((now - state.last) / 1000, 0.05);
      const distance = state.position - target;
      const easing = 14 + Math.min(20, Math.max(0, Math.abs(distance) / rowHeight - 1) * 3);
      const slope = state.velocity + easing * distance;
      const decay = Math.exp(-easing * seconds);
      state.position = target + (distance + slope * seconds) * decay;
      state.velocity = (state.velocity - easing * slope * seconds) * decay;
      state.last = now;
      if (Math.abs(state.position - target) < 0.35 && Math.abs(state.velocity) < 5) {
        state.frame = 0;
        list.scrollTop = target;
        delete list.dataset.rolling;
        return;
      }
      list.scrollTop = state.position;
      state.frame = requestAnimationFrame(advance);
    }
    state.frame = requestAnimationFrame(advance);
  }

  useLayoutEffect(() => {
    const list = track.current;
    const rowHeight = list?.firstElementChild?.getBoundingClientRect().height;
    if (!list || !rowHeight) return;
    list.scrollTop = (middle + parts.indexOf(initialValue.current)) * rowHeight;
    let accumulated = 0;
    let lastEvent = -Infinity;
    const stepThreshold = 18;
    function onWheel(event: WheelEvent) {
      if (!list || !rowHeight || !event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      const direction = Math.sign(event.deltaY);
      if (event.timeStamp - lastEvent > 150 || Math.sign(accumulated) !== direction) accumulated = 0;
      lastEvent = event.timeStamp;
      accumulated += event.deltaMode ? direction * stepThreshold : event.deltaY;
      if (Math.abs(accumulated) < stepThreshold) return;
      accumulated = 0;
      const current = pendingIndex.current ?? Math.round(list.scrollTop / rowHeight);
      const next = Math.max(0, Math.min(count * 5 - 1, current + direction));
      scrollToIndex(list, rowHeight, next);
    }
    list.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      list.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(motion.current.frame);
      motion.current.frame = 0;
    };
  }, [count, middle, parts]);

  function choose(index: number) {
    const list = track.current;
    const rowHeight = list?.firstElementChild?.getBoundingClientRect().height;
    if (!list || !rowHeight) return;
    scrollToIndex(list, rowHeight, index);
  }

  return (
    <div className="time-column">
      <small id={id}>{label}</small>
      <div className="time-wheel">
        <div
          className="time-values"
          ref={track}
          role="listbox"
          tabIndex={0}
          aria-labelledby={id}
          aria-activedescendant={`${id}-${value}`}
          onPointerDown={(event) => {
            cancelAnimationFrame(motion.current.frame);
            motion.current.frame = 0;
            pendingIndex.current = null;
            delete event.currentTarget.dataset.rolling;
          }}
          onScroll={(event) => {
            const list = event.currentTarget;
            const rowHeight = list.firstElementChild?.getBoundingClientRect().height;
            if (!rowHeight) return;
            const index = Math.round(list.scrollTop / rowHeight);
            if (motion.current.frame) return;
            if (pendingIndex.current !== null) {
              if (Math.abs(list.scrollTop - pendingIndex.current * rowHeight) > 1) return;
              pendingIndex.current = null;
            }
            const nextIndex = normalize(index);
            if (index < count || index >= 4 * count) {
              list.scrollTop = (middle + nextIndex) * rowHeight;
            }
            if (parts[nextIndex] !== value) onChange(parts[nextIndex]);
          }}
          onKeyDown={(event) => {
            const rowHeight = event.currentTarget.firstElementChild?.getBoundingClientRect().height;
            if (!rowHeight) return;
            const index = pendingIndex.current ?? Math.round(event.currentTarget.scrollTop / rowHeight);
            const destinations: Record<string, number> = {
              ArrowUp: index - 1,
              ArrowDown: index + 1,
              Home: middle,
              End: middle + count - 1,
            };
            const next = destinations[event.key];
            if (next === undefined) return;
            event.preventDefault();
            choose(next);
          }}
        >
          {Array.from({ length: count * 5 }, (_, index) => {
            const part = parts[index % count];
            const logical = index >= middle && index < middle + count;
            return (
              <div key={index} className="time-option" id={logical ? `${id}-${part}` : undefined}
                role={logical ? "option" : undefined} aria-hidden={!logical || undefined}
                aria-selected={logical ? value === part : undefined} data-active={value === part}
                onClick={() => {
                  track.current?.focus({ preventScroll: true });
                  choose(index);
                }}>
                {part}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function TimePicker({ value, onChange, manual = false }: {
  value: string;
  onChange: Dispatch<SetStateAction<string>>;
  manual?: boolean;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wheel = useRef<HTMLDetailsElement>(null);
  const [hours = "00", minutes = "00"] = isClockTime(value) ? value.split(":") : [];
  return (
    <fieldset className="task-time-field">
      <legend>{manual ? t("time") : t("scheduledTime")}</legend>
      {manual && (
        <input
          className="time-manual"
          aria-label={t("timeInputFormat")}
          placeholder={t("timePlaceholder")}
          title={t("timeInputHelp")}
          inputMode="numeric"
          pattern={clockTimePattern}
          value={value}
          onKeyDown={(event) => {
            const input = event.currentTarget;
            const caret = input.selectionStart;
            if (caret !== input.selectionEnd || value[2] !== ":") return;
            if (event.key === "Delete" && caret === 2) input.setSelectionRange(3, 3);
            if (event.key === "Backspace" && caret === 3) input.setSelectionRange(2, 2);
          }}
          onChange={(event) => {
            const input = event.currentTarget;
            const raw = input.value;
            const digits = raw.replace(/\D/g, "").slice(0, 4);
            const formatted = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
            if (raw !== formatted) {
              const digitsBeforeCaret = raw.slice(0, input.selectionStart ?? raw.length).replace(/\D/g, "").length;
              const caret = digitsBeforeCaret + (digitsBeforeCaret > 2 ? 1 : 0);
              input.value = formatted;
              input.setSelectionRange(caret, caret);
            }
            if (wheel.current) wheel.current.open = false;
            onChange(formatted);
          }}
        />
      )}
      <details ref={wheel} className="time-picker" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>{manual ? t("chooseWheels") : value || t("noTime")}</summary>
        {open && <div className="time-columns">
          <TimeWheel label={t("hours")} parts={hourValues} value={hours}
            onChange={(part) => onChange((previous) => `${part}:${isClockTime(previous) ? previous.slice(3) : "00"}`)} />
          <TimeWheel label={t("minutes")} parts={timeValues} value={minutes}
            onChange={(part) => onChange((previous) => `${isClockTime(previous) ? previous.slice(0, 2) : "00"}:${part}`)} />
        </div>}
        <div className="time-picker-footer">
          <button type="button" onClick={(event) => {
            onChange("");
            const picker = event.currentTarget.closest("details");
            if (picker) {
              picker.open = false;
              picker.querySelector("summary")?.focus();
            }
          }}>{t("noTime")}</button>
          <button type="button" onClick={(event) => {
            const picker = event.currentTarget.closest("details");
            if (picker) {
              picker.open = false;
              picker.querySelector("summary")?.focus();
            }
          }}>{t("done")}</button>
        </div>
      </details>
    </fieldset>
  );
}

import { useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n";
import { calendarDay, monthGrid, shiftDay } from "./calendar";
import { calendarNoteColor, PlanEntryList, type CalendarNote, type PlanActions } from "./plan-entry";

export function CalendarPage({ date, today, notes, actions, onSelect, onMonthTransition }: {
  date: Date;
  today: Date;
  notes: CalendarNote[];
  onSelect: (date: Date) => void;
  actions: PlanActions;
  onMonthTransition: (direction: "previous" | "next", update: () => void) => void;
}) {
  const { locale, weekdays, t } = useLanguage();
  const [offset, setOffset] = useState(0);
  const dayPanel = useRef<HTMLDivElement>(null);
  const dayContent = useRef<HTMLDivElement>(null);
  const dayFade = useRef<Animation | null>(null);
  const month = new Date(date.getFullYear(), date.getMonth() + offset, 1);
  const active = calendarDay(date);
  const current = calendarDay(today);
  const readOnly = active < current;
  const weekStart = shiftDay(today, -((today.getDay() + 6) % 7));
  const weekFirst = calendarDay(weekStart);
  const weekLast = calendarDay(shiftDay(weekStart, 6));
  const dayNotes = notes.filter((note) => note.day === active);

  useLayoutEffect(() => {
    const panel = dayPanel.current;
    const content = dayContent.current;
    if (!panel || !content) return;
    let height = content.offsetHeight;
    let animation: Animation | undefined;
    const observer = new ResizeObserver(() => {
      const next = content.offsetHeight;
      if (next === height) return;
      const from = animation?.playState === "running" ? panel.offsetHeight : height;
      height = next;
      animation?.cancel();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        animation = panel.animate(
          [{ height: `${from}px` }, { height: `${next}px` }],
          { duration: 360, easing: "cubic-bezier(0.25, 0.65, 0.3, 1)" },
        );
      }
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      animation?.cancel();
      dayFade.current?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    if (!dayFade.current || !dayContent.current) return;
    dayFade.current.cancel();
    dayFade.current = dayContent.current.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 250, easing: "ease-out" },
    );
  }, [active]);

  function choose(day: Date) {
    const select = () => {
      const update = () => {
        onSelect(day);
        setOffset(0);
      };
      const target = new Date(day.getFullYear(), day.getMonth(), 1);
      if (+target === +month) update();
      else onMonthTransition(target < month ? "previous" : "next", update);
    };
    const content = dayContent.current;
    if (!content || calendarDay(day) === active || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dayFade.current?.cancel();
      dayFade.current = null;
      select();
      return;
    }
    const opacity = getComputedStyle(content).opacity;
    dayFade.current?.cancel();
    const fade = content.animate(
      [{ opacity }, { opacity: 0 }],
      { duration: 180, easing: "ease-in", fill: "forwards" },
    );
    dayFade.current = fade;
    void fade.finished.then(select, () => {});
  }

  return (
    <section className="calendar-page">
      <div className="calendar-page-heading">
        <div>
          <a className="app-brand" href="#" aria-label={t("home")}>DayFlow</a>
          <h1>{t("calendar")}</h1>
        </div>
        <button type="button" className="add" disabled={readOnly} onClick={actions.add}>{t("addEntry")}</button>
      </div>
      <div className="month-controls">
        <button type="button" className="week-arrow week-arrow--previous" aria-label={t("previousMonth")}
          onClick={() => onMonthTransition("previous", () => setOffset((value) => value - 1))} />
        <strong aria-live="polite">{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</strong>
        <button type="button" className="week-arrow" aria-label={t("nextMonth")}
          onClick={() => onMonthTransition("next", () => setOffset((value) => value + 1))} />
        <button type="button" onClick={() => choose(today)}>{t("today")}</button>
      </div>
      <div className="calendar-table calendar-month-content">
        {weekdays.map((day) => <small key={day}>{day}</small>)}
        {monthGrid(month).map((day) => {
          const value = calendarDay(day);
          const entries = notes.filter((note) => note.day === value);
          return (
            <button type="button" key={value} className="calendar-cell"
              data-week={value >= weekFirst && value <= weekLast}
              data-outside={day.getMonth() !== month.getMonth()}
              aria-current={value === current ? "date" : undefined}
              aria-pressed={value === active}
              aria-label={t("calendarCell", { date: day.toLocaleDateString(locale), count: entries.length })}
              onClick={() => choose(day)}>
              <span className="calendar-cell-number">{day.getDate()}</span>
              {entries.slice(0, 2).map((note) => (
                <span key={note.id} className="calendar-note-preview"
                  style={{ borderColor: calendarNoteColor(note), textDecoration: note.done ? "line-through" : undefined }}>
                  {note.time && <time dateTime={note.time}>{note.time} </time>}{note.title || note.text}
                </span>
              ))}
              {entries.length > 2 && <small>+{entries.length - 2}</small>}
            </button>
          );
        })}
      </div>
      <div className="calendar-day-panel" ref={dayPanel}>
        <div className="calendar-day-content" ref={dayContent}>
          <h2 className="calendar-notes-heading">{date.toLocaleDateString(locale, { day: "numeric", month: "long" })}</h2>
          {readOnly && <small>{t("pastDay")}</small>}
          {!dayNotes.length && <p>{t("noEntries")}</p>}
          <PlanEntryList notes={dayNotes} actions={actions} readOnly={readOnly} />
        </div>
      </div>
    </section>
  );
}

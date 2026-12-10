import { useState } from "react";
import { useLanguage } from "../../i18n";
import { calendarDay, monthGrid, shiftDay } from "./calendar";
import { calendarNoteColor, trackDialogGlow, type CalendarNote } from "./plan-entry";

type HabitStatus = { index: number; label: string; done: boolean };


function firstOfMonth(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

export function HabitHistory({ habitsOn, entries, selected, today, onSelect, onWeekTransition }: {
  habitsOn: (date: Date) => HabitStatus[];
  entries: CalendarNote[];
  selected: number;
  today: Date;
  onSelect: (date: Date) => void;
  onWeekTransition: (direction: "previous" | "next", update: () => void) => void;
}) {
  const { locale, weekdays, t } = useLanguage();
  const weekFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
  const [offset, setOffset] = useState(0);
  const [pickerMonth, setPickerMonth] = useState<Date | null>(null);
  const monday = shiftDay(today, -((today.getDay() + 6) % 7));
  const start = shiftDay(monday, offset * 7);
  const end = shiftDay(start, 6);
  const todayKey = calendarDay(today);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(start, index);
    const key = calendarDay(date);
    return { date, key, habits: habitsOn(date), plans: entries.filter((entry) => entry.day === key && entry.done) };
  });
  const active = days.find(({ key }) => key === selected) ??
    days.find(({ key }) => key === todayKey) ?? days[0];
  const weekLabel = weekFormat.formatRange(start, end);
  const monthDays = pickerMonth ? monthGrid(pickerMonth) : [];

  function chooseWeek(next: number) {
    const update = () => {
      setOffset(next);
      onSelect(next === 0 ? today : shiftDay(monday, next * 7));
      setPickerMonth(null);
    };
    if (next === offset) update();
    else onWeekTransition(next < offset ? "previous" : "next", update);
  }

  return (
    <section className="calendar-page habit-history-page">
      <a className="app-brand" href="#" aria-label={t("home")}>DayFlow</a>
      <h1>{t("weeklyHistory")}</h1>
      <div className="month-controls history-week-controls">
        <button type="button" className="week-arrow week-arrow--previous" aria-label={t("previousWeek")} onClick={() => chooseWeek(offset - 1)} />
        <button type="button" className="week-open" aria-haspopup="dialog" aria-live="polite"
          onClick={() => setPickerMonth(firstOfMonth(active.date))}>{weekLabel}</button>
        <button type="button" className="week-arrow" aria-label={t("nextWeek")} disabled={offset === 0} onClick={() => chooseWeek(offset + 1)} />
        <button type="button" className="week-today" onClick={() => chooseWeek(0)}>{t("currentWeek")}</button>
      </div>
      {pickerMonth && (
        <dialog className="calendar-note-dialog week-picker" aria-labelledby="week-picker-title"
          ref={(element) => { if (element && !element.open) element.showModal(); }}
          onPointerMove={trackDialogGlow}
          onCancel={() => setPickerMonth(null)}>
          <h2 id="week-picker-title">{t("chooseWeek")}</h2>
          <div className="month-controls">
            <button type="button" className="week-arrow week-arrow--previous" aria-label={t("previousMonth")}
              onClick={() => setPickerMonth(firstOfMonth(pickerMonth, -1))} />
            <strong aria-live="polite">{pickerMonth.toLocaleDateString(locale, { month: "long", year: "numeric" })}</strong>
            <button type="button" className="week-arrow" aria-label={t("nextMonth")}
              disabled={calendarDay(pickerMonth) >= calendarDay(firstOfMonth(today))}
              onClick={() => setPickerMonth(firstOfMonth(pickerMonth, 1))} />
          </div>
          <div className="week-picker-days">
            {weekdays.map((day) => <small key={day}>{day}</small>)}
          </div>
          {Array.from({ length: monthDays.length / 7 }, (_, index) => {
            const week = monthDays.slice(index * 7, index * 7 + 7);
            const first = week[0];
            const weekOffset = Math.round((first.getTime() - monday.getTime()) / (7 * 86400000));
            return (
              <button type="button" className="week-picker-days week-picker-row" key={calendarDay(first)}
                aria-label={weekFormat.formatRange(first, week[6])}
                aria-pressed={weekOffset === offset} disabled={weekOffset > 0}
                onClick={() => chooseWeek(weekOffset)}>
                {week.map((date) => (
                  <span key={calendarDay(date)} data-today={calendarDay(date) === todayKey}
                    data-outside={date.getMonth() !== pickerMonth.getMonth()}>{date.getDate()}</span>
                ))}
              </button>
            );
          })}
          <div className="account-dialog-actions">
            <button type="button" onClick={() => setPickerMonth(null)}>{t("close")}</button>
          </div>
        </dialog>
      )}
      <div className="history-week-content">
      <div className="calendar-table history-grid">
        {days.map(({ date, key, habits, plans }) => {
          const done = habits.filter((habit) => habit.done).length;
          return (
            <button type="button" className="calendar-cell" key={key}
              aria-current={key === todayKey ? "date" : undefined}
              aria-pressed={key === active.key}
              aria-label={t("historyCell", { date: date.toLocaleDateString(locale), done, total: habits.length, plans: plans.length })}
              onClick={() => onSelect(date)}>
              <span className="history-day-label">
                <small>{date.toLocaleDateString(locale, { weekday: "short" })}</small>
                <span className="calendar-cell-number">{date.getDate()}</span>
              </span>
              <span className="history-progress" aria-hidden="true">
                <span style={{ width: `${habits.length ? done / habits.length * 100 : 0}%` }}></span>
              </span>
              <span className="history-day-counts">
                <span className="history-count">{done}/{habits.length}</span>
                <span className="history-count" aria-hidden="true">✓ {plans.length}</span>
              </span>
            </button>
          );
        })}
      </div>
      <h2 className="calendar-notes-heading">{active.date.toLocaleDateString(locale, { day: "numeric", month: "long" })}</h2>
      <div className="history-details">
      <div>
      <h3>{t("habits")}</h3>
      {!active.habits.length && <p>{t("noHabits")}</p>}
      <ul className="history-habits">
        {active.habits.map(({ index, label, done }) => (
          <li key={index}>
            <span>{label}</span>
            <small>{done ? t("completed") : t("unmarked")}</small>
          </li>
        ))}
      </ul>
      </div>
      <div>
      <h3>{t("completedEntries")}</h3>
      {!active.plans.length && <p>{t("noCompletedEntries")}</p>}
      <ul className="calendar-notes">
        {active.plans.map((entry) => (
          <li key={entry.id} style={{ borderColor: calendarNoteColor(entry) }}>
            <span>
              {entry.time && <time dateTime={entry.time}>{entry.time} </time>}
              {entry.title ? <strong>{entry.title}</strong> : entry.text}
              {entry.title && entry.text && <span className="calendar-note-text">{entry.text}</span>}
            </span>
          </li>
        ))}
      </ul>
      </div>
      </div>
      </div>
    </section>
  );
}

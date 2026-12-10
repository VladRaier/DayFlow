import { useState } from "react";
import { useLanguage } from "../i18n";

export const minimumRegistrationAge = 6;

function BirthDateMenu({ label, value, count, format, onSelect }: {
  label: string;
  value: number;
  count: number;
  format: (index: number) => string | number;
  onSelect: (index: number) => void;
}) {
  if (!count) return <button type="button" className="birth-date-trigger" disabled>{label}</button>;

  return (
    <details className="birth-date-menu" name="birth-date"
      onToggle={(event) => {
        const menu = event.currentTarget;
        if (!menu.open) return;
        const { top, bottom } = menu.getBoundingClientRect();
        const above = top - 8;
        const below = window.innerHeight - bottom - 8;
        const placeAbove = below < 180 && above > below;
        menu.dataset.above = String(placeAbove);
        menu.style.setProperty("--birth-menu-space", `${Math.max(0, (placeAbove ? above : below) - 6)}px`);
        const list = menu.querySelector("ul");
        const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (list && selected) list.scrollTop = selected.offsetTop - list.clientHeight / 2 + selected.offsetHeight / 2;
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}>
      <summary className="birth-date-trigger" aria-label={value ? `${label}: ${format(value)}` : label}>
        {value ? format(value) : label}
      </summary>
      <ul>
        {Array.from({ length: count }, (_, index) => index + 1).map((option) => (
          <li key={option}>
            <button type="button" aria-pressed={option === value} onClick={(event) => {
              const menu = event.currentTarget.closest("details");
              menu?.querySelector("summary")?.focus({ preventScroll: true });
              if (menu) menu.open = false;
              onSelect(option);
            }}>{format(option)}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function BirthDatePicker({ today, invalid, onChange }: {
  today: Date;
  invalid: boolean;
  onChange: () => void;
}) {
  const { locale, t } = useLanguage();
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(0);
  const [day, setDay] = useState(0);
  const lastYear = today.getFullYear() - minimumRegistrationAge;
  const lastMonth = today.getMonth() + 1;
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "long" });

  function dayLimit(selectedYear: number, selectedMonth: number) {
    const daysInMonth = new Date(selectedYear < 100 ? selectedYear + 400 : selectedYear, selectedMonth, 0).getDate();
    return selectedYear === lastYear && selectedMonth === lastMonth
      ? Math.min(daysInMonth, today.getDate())
      : daysInMonth;
  }

  function update(nextYear: number, nextMonth: number) {
    setYear(nextYear);
    const allowedMonth = nextYear && nextMonth <= (nextYear === lastYear ? lastMonth : 12) ? nextMonth : 0;
    setMonth(allowedMonth);
    if (!allowedMonth || day > dayLimit(nextYear, allowedMonth)) setDay(0);
    onChange();
  }

  const birthday = year && month && day
    ? [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-")
    : "";

  return (
    <fieldset className="birth-date-picker" aria-describedby={invalid ? "birth-error" : undefined}>
      <legend>{t("birthDate")}</legend>
      <div className="birth-date-fields">
        <BirthDateMenu label={t("birthYear")} value={year ? lastYear - year + 1 : 0} count={lastYear}
          format={(index) => lastYear - index + 1} onSelect={(index) => update(lastYear - index + 1, month)} />
        <BirthDateMenu label={t("birthMonth")} value={month} count={!year ? 0 : year === lastYear ? lastMonth : 12}
          format={(index) => monthFormat.format(new Date(2000, index - 1, 1))}
          onSelect={(nextMonth) => update(year, nextMonth)} />
        <BirthDateMenu label={t("birthDay")} value={day} count={month ? dayLimit(year, month) : 0}
          format={(index) => index} onSelect={(nextDay) => { setDay(nextDay); onChange(); }} />
      </div>
      <input type="hidden" name="birthday" value={birthday} />
    </fieldset>
  );
}

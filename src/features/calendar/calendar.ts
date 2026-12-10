import type { Language } from "../../i18n";

export function calendarDay(date: Date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function shiftDay(date: Date, amount: number) {
  const shifted = new Date(date);
  shifted.setDate(date.getDate() + amount);
  return shifted;
}

export function monthGrid(date: Date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const leading = (first.getDay() + 6) % 7;
  return Array.from({ length: Math.ceil((leading + last) / 7) * 7 }, (_, index) =>
    shiftDay(first, index - leading),
  );
}

const zodiac = [
  { ru: "Водолей", en: "Aquarius", cutoff: 20 },
  { ru: "Рыбы", en: "Pisces", cutoff: 19 },
  { ru: "Овен", en: "Aries", cutoff: 21 },
  { ru: "Телец", en: "Taurus", cutoff: 20 },
  { ru: "Близнецы", en: "Gemini", cutoff: 21 },
  { ru: "Рак", en: "Cancer", cutoff: 21 },
  { ru: "Лев", en: "Leo", cutoff: 23 },
  { ru: "Дева", en: "Virgo", cutoff: 23 },
  { ru: "Весы", en: "Libra", cutoff: 23 },
  { ru: "Скорпион", en: "Scorpio", cutoff: 23 },
  { ru: "Стрелец", en: "Sagittarius", cutoff: 22 },
  { ru: "Козерог", en: "Capricorn", cutoff: 22 },
] as const;

export const zodiacName = (index: number, language: Language) => zodiac[index][language];

export function birthProfile(value: string, today: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const birth = new Date(value + "T12:00:00");
  if (year < 1 || birth.getFullYear() !== year || birth.getMonth() + 1 !== month ||
    birth.getDate() !== day || calendarDay(birth) > calendarDay(today)) return null;

  const birthdayPassed = (today.getMonth() + 1) * 100 + today.getDate() >= month * 100 + day;
  const signIndex = day >= zodiac[month - 1].cutoff ? month - 1 : (month + 10) % 12;
  return { age: today.getFullYear() - year - (birthdayPassed ? 0 : 1), signIndex };
}

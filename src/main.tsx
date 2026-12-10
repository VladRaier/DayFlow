import { useState, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { fetchNews, migrateLikes, recommendNews, topicScores, type NewsItem, type NewsLikes } from "./features/news/news";
import { newsTopics } from "./features/news/news-topics";
import { birthProfile, calendarDay, shiftDay, zodiacName } from "./features/calendar/calendar";
import { CalendarPage } from "./features/calendar/calendar-page";
import { BirthDatePicker, minimumRegistrationAge } from "./components/birth-date-picker";
import { HabitHistory } from "./features/calendar/habit-history";
import { loadPlanEntries, PlanEntryDialog, PlanEntryList, trackDialogGlow, type CalendarNote, type PlanActions } from "./features/calendar/plan-entry";
import { AccentPicker } from "./components/accent-picker";
import { DayCard, type DayPlay } from "./components/day-card";
import { PageScrollbar } from "./components/page-scrollbar";
import { PageEyedropper } from "./components/page-eyedropper";
import { getLocale, LanguageContext, useLanguage, type Language } from "./i18n";
import "./styles/style.css";

function saved<T>(key: string, initial: T | (() => T), migrate?: (value: T) => T) {
  const [value, set] = useState<T>(() => {
    const stored = JSON.parse(localStorage.getItem("df:" + key) ?? "null");
    if (stored === null) return typeof initial === "function" ? (initial as () => T)() : initial;
    return migrate ? migrate(stored) : stored;
  });
  useEffect(
    () => localStorage.setItem("df:" + key, JSON.stringify(value)),
    [value, key],
  );
  return [value, set] as const;
}
const themes = ["Aurora", "Daylight", "Onyx", "Rose"] as const;
type Theme = typeof themes[number];
type Appearance = {
  background?: Theme;
  cards?: Theme;
  sidebar?: Theme;
  hideGreeting?: boolean;
  hideGreetingImage?: boolean;
  accent?: string;
  glowColor?: string;
  glowIntensity?: number;
};
type Habit = { label: string; startsOn?: number };
type Edit = { index?: number };
type Account = { name: string; birthday: string; signedIn: boolean };
type SavedNews = Pick<NewsItem, "id" | "topic" | "title"> & { url: string };

function accentInk(color: string, mix = 0, glowColor = "#ffffff") {
  const channels = [1, 3, 5].map((start) => {
    const channel = (parseInt(color.slice(start, start + 2), 16) * (1 - mix)
      + parseInt(glowColor.slice(start, start + 2), 16) * mix) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179
    ? "#111" : "#fff";
}


const defaultHabitLabels = [
  { ru: "Выпить воду", en: "Drink water" },
  { ru: "Читать 20 минут", en: "Read for 20 minutes" },
  { ru: "Прогулка", en: "Go for a walk" },
];
const defaultHabits: Habit[] = defaultHabitLabels.map(({ ru }) => ({ label: ru }));

function habitLabel(habit: Habit, index: number, language: Language) {
  const original = defaultHabitLabels[index];
  return habit.startsOn === undefined && original?.ru === habit.label ? original[language] : habit.label;
}

function migrateHabits(
  habits: (Habit | string)[],
  done: Record<string, boolean>,
  today: number,
): Habit[] {
  const firstSeen: Record<number, number> = {};
  for (const key of Object.keys(done)) {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})h(\d+)$/.exec(key);
    if (!match) continue;
    const [, day, month, year, position] = match;
    const index = Number(position);
    const date = Number(year + month + day);
    firstSeen[index] = Math.min(firstSeen[index] ?? date, date);
  }
  return habits.map((habit, index) => {
    if (typeof habit !== "string") return habit;
    if (index < defaultHabits.length) return { label: habit };
    return { label: habit, startsOn: firstSeen[index] ?? today };
  });
}

function isPast(date: Date, today = new Date()) {
  return calendarDay(date) < calendarDay(today);
}

const viewTransitionClasses = [
  "page-transition",
  "week-transition-previous",
  "week-transition-next",
  "sidebar-theme-transition",
] as const;

function transitionView(
  activeTransition: { current: ViewTransition | null },
  update: () => void,
  transitionClass?: (typeof viewTransitionClasses)[number],
) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  const classes = document.documentElement.classList;
  classes.remove(...viewTransitionClasses);
  if (transitionClass) classes.add(transitionClass);
  const transition = document.startViewTransition(() => flushSync(update));
  activeTransition.current = transition;
  const finish = () => {
    if (activeTransition.current !== transition) return;
    activeTransition.current = null;
    classes.remove(...viewTransitionClasses);
  };
  void transition.finished.then(finish, finish);
}

function PageGlows() {
  return <>
    <div className="page-glow page-glow-lower" aria-hidden="true" />
    <div className="page-glow page-glow-upper" aria-hidden="true" />
  </>;
}

function App({ switchLanguage }: { switchLanguage: () => void }) {
  const { language, locale, weekdays, t } = useLanguage();
  const topics = newsTopics.map(({ label }) => label[language]);
  const languageButton = (
    <button type="button" className="language-switch" onClick={switchLanguage} aria-label={t("switchLanguage")}>
      <span lang={language === "ru" ? "en" : "ru"}>{language === "ru" ? "EN" : "RU"}</span>
    </button>
  );
  const [page, setPage] = useState(() => location.hash);
  const activeTransition = useRef<ViewTransition | null>(null);
  const slideCalendar = (direction: "previous" | "next", update: () => void) =>
    transitionView(activeTransition, update, direction === "previous" ? "week-transition-previous" : "week-transition-next");
  const savedPage = page === "#saved";
  const calendarPage = page === "#calendar";
  const historyPage = page === "#history";
  const homePage = !savedPage && !calendarPage && !historyPage;
  useEffect(() => {
    function navigate() {
      const destination = location.hash;
      transitionView(activeTransition, () => {
        window.scrollTo(0, 0);
        setPage(destination);
      }, "page-transition");
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const [theme, setTheme] = saved<Theme>("theme", "Aurora");
  const [appearance, setAppearance] = saved<Appearance>("appearance", {});
  const [account, setAccount] = saved<Account | null>("account", null);
  const activeTheme = account ? theme : "Aurora";
  const activeAppearance = account ? appearance : {};
  const accent = activeAppearance.accent ?? (activeTheme === "Rose" ? "#a74775" : "#3562d3");
  const glowColor = activeAppearance.glowColor ?? "#ffffff";
  const [sampleTarget, setSampleTarget] = useState<"accent" | "glowColor" | null>(null);
  const [samplePreview, setSamplePreview] = useState<string | null>(null);
  const glowIntensity = activeAppearance.glowIntensity ?? 10;
  const glowMix = glowIntensity * 0.0071;
  const palette = {
    "data-background": activeAppearance.background ?? activeTheme,
    "data-cards": activeAppearance.cards ?? activeTheme,
    "data-glow": glowIntensity === 0 ? "off" : undefined,
    "data-color-sampling": sampleTarget ?? undefined,
    "data-color-preview": samplePreview ? sampleTarget : undefined,
    style: {
      "--accent": accent,
      "--accent-ink": accentInk(accent),
      "--glow-color": glowColor,
      "--glow-fill": `${glowIntensity * 0.49}%`,
      "--glow-inner": `${glowIntensity * 0.61}%`,
      "--glow-outer": `${glowIntensity * 0.33}%`,
      "--accent-hover-mix": `${glowMix * 100}%`,
      "--accent-hover-ink": accentInk(accent, glowMix, glowColor),
      "--preview-color": samplePreview ?? undefined,
      "--preview-ink": samplePreview ? accentInk(samplePreview) : undefined,
    } as CSSProperties,
  };
  const [confirmAccountDelete, setConfirmAccountDelete] = useState(false);
  const [birthError, setBirthError] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [hiddenHints, setHiddenHints] = saved("hiddenHints", { interests: false });
  const signedOut = !account?.signedIn;
  const [menu, setMenu] = useState<"closed" | "hover" | "pinned" | "dismissed">("closed");
  const open = menu === "hover" || menu === "pinned";
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuContent = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (open) return;
    menuContent.current?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((details) => {
      details.open = false;
    });
  }, [open]);
  const topicPicker = useRef<HTMLDetailsElement>(null);
  const topicPickerExit = useRef<Animation | null>(null);
  const newsPanel = useRef<HTMLElement>(null);
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const current = new Date();
      tick(current);
      timer = window.setTimeout(refresh, 60000 - (current.getTime() % 60000));
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const [selectedDate, select] = useState<Date | null>(null);
  const date = selectedDate ?? now;
  const profile = account ? birthProfile(account.birthday, now) : null;
  const greetingTime = now.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const key = date.toLocaleDateString("ru");
  const [calendarNotes, setCalendarNotes] = saved<CalendarNote[]>("planEntries", loadPlanEntries);
  useEffect(() => {
    localStorage.removeItem("df:tasks");
    localStorage.removeItem("df:calendarNotes");
  }, []);
  const [planDraft, setPlanDraft] = useState<CalendarNote | null>(null);
  const [planDelete, setPlanDelete] = useState<CalendarNote | null>(null);
  const readOnly = isPast(date, now);
  const [done, mark] = saved<Record<string, boolean>>("done", {});
  const [habits, setHabits] = saved("habits", defaultHabits, (stored) =>
    migrateHabits(stored, done, calendarDay(now)),
  );
  const [archivedHabits, archiveHabit] = saved<Record<number, number>>("archivedHabits", {});
  const [dayPlay, setDayPlay] = saved<Record<number, DayPlay>>("dayPlay", {});
  const activeDay = calendarDay(date);
  const habitsForDay = (day: number) => habits.map((habit, index) => ({
    ...habit, index, label: habitLabel(habit, index, language),
  }))
    .filter(({ index, startsOn }) =>
      day >= (startsOn ?? -Infinity) && day < (archivedHabits[index] ?? Infinity),
    );
  const visibleHabits = habitsForDay(activeDay);
  const [likes, like] = saved<NewsLikes>("likes", {}, migrateLikes);
  const [dislikes, dislike] = saved<NewsLikes>("dislikes", {});
  const [selectedTopics, setSelectedTopics] = saved<number[]>("newsTopics", [0, 1, 2]);
  const availableTopics = topics.map((label, index) => ({ label, index }))
    .filter(({ index }) => !selectedTopics.includes(index));
  const [bookmarks, setBookmarks] = saved<SavedNews[]>("savedNews", []);
  const [bookmarkSignals, setBookmarkSignals] = saved<NewsLikes>("bookmarkSignals", () =>
    Object.fromEntries(bookmarks.map(({ id, topic }) => [id, topic])),
  );
  const interestScores = topicScores(topics.length, likes, dislikes, bookmarkSignals);
  const feedbackTopics = new Set([...Object.values(likes), ...Object.values(dislikes), ...Object.values(bookmarkSignals)]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [refreshVersion, requestRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [unavailable, setUnavailable] = useState<number[]>([]);
  useEffect(() => {
    if (signedOut || !selectedTopics.length) {
      setRefreshing(false);
      setLastRefresh(null);
      setUnavailable([]);
      return;
    }
    let active: AbortController | undefined;
    async function refresh() {
      if (active) return;
      const controller = new AbortController();
      active = controller;
      setRefreshing(true);
      try {
        const incoming = await fetchNews(selectedTopics, controller.signal);
        if (controller.signal.aborted) return;
        setUnavailable(incoming.filter((item) => !item.url).map(({ topic }) => topic));
        setNews((previous) => incoming.flatMap((item) => {
          if (item.url) return [item];
          const cached = previous.filter((entry) => entry.topic === item.topic && entry.url);
          return cached.length ? cached : [item];
        }));
        setLastRefresh(new Date());
      } finally {
        active = undefined;
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }
    const run = () => { void refresh().catch(() => {}); };
    run();
    const timer = setInterval(run, 5 * 60 * 1000);
    return () => {
      clearInterval(timer);
      active?.abort();
    };
  }, [refreshVersion, selectedTopics, signedOut]);
  const [edit, show] = useState<Edit | null>(null);
  const planNotes = calendarNotes.filter((note) => note.day === activeDay);
  const todayKey = calendarDay(now);
  const planActions: PlanActions = {
    add: () => setPlanDraft({ id: "", day: activeDay, text: "", color: "blue" }),
    edit: setPlanDraft,
    remove: setPlanDelete,
    toggle: (note) => {
      if (note.day < calendarDay(new Date())) return;
      setCalendarNotes((previous) => previous.map((entry) =>
        entry.id === note.id ? { ...entry, done: !entry.done } : entry,
      ));
    },
  };
  const editedIndex = edit?.index;
  const h = now.getHours();
  const period = h < 6 || h >= 22 ? "night" : h < 12 ? "morning" : h < 18 ? "day" : "evening";
  const title = {
    night: t("greetingNight"),
    morning: t("greetingMorning"),
    day: t("greetingDay"),
    evening: t("greetingEvening"),
  }[period];
  const monday = -((date.getDay() + 6) % 7);
  function chooseDay(next: Date) {
    select(calendarDay(next) === calendarDay(now) ? null : next);
  }

  function removeBookmark(id: string) {
    setBookmarks((previous) => previous.filter((item) => item.id !== id));
    setBookmarkSignals((previous) => {
      const remaining = { ...previous };
      delete remaining[id];
      return remaining;
    });
  }

  function reactToNews(id: string, topic: number, positive: boolean) {
    const activeSignals = positive ? likes : dislikes;
    const setActive = positive ? like : dislike;
    const setOpposite = positive ? dislike : like;
    const withoutItem = (previous: NewsLikes) => {
      if (!Object.hasOwn(previous, id)) return previous;
      const remaining = { ...previous };
      delete remaining[id];
      return remaining;
    };
    if (Object.hasOwn(activeSignals, id)) setActive(withoutItem);
    else {
      setActive((previous) => ({ ...previous, [id]: topic }));
      setOpposite(withoutItem);
    }
  }
  function changeTheme(next: Theme) {
    if (next === theme) return;
    transitionView(activeTransition, () => setTheme(next));
  }

  function closeTopicPicker(picker: HTMLDetailsElement, delay = 0) {
    if (!picker.open || topicPickerExit.current) return;
    const list = picker.querySelector("ul");
    if (!list || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      picker.open = false;
      return;
    }
    const exit = list.animate(
      { opacity: [1, 0], translate: ["0 0", "0 -7px"] },
      { delay, duration: 340, easing: "ease-in-out", fill: "forwards" },
    );
    topicPickerExit.current = exit;
    void exit.finished.then(() => {
      picker.open = false;
      exit.cancel();
      topicPickerExit.current = null;
    }, () => {});
  }

  function addTopic(index: number, button: HTMLButtonElement) {
    const row = button.closest("li");
    const picker = topicPicker.current;
    picker?.querySelector("summary")?.focus({ preventScroll: true });
    const add = () => {
      setSelectedTopics((previous) => previous.includes(index) ? previous : [...previous, index]);
      if (picker && !picker.querySelector("li:not([inert])")) closeTopicPicker(picker);
    };
    if (!row) {
      add();
      return;
    }
    row.inert = true;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      add();
      return;
    }
    const collapse = row.animate(
      { height: [`${row.offsetHeight}px`, "0px"], marginBlockEnd: ["0px", "-3px"], opacity: [1, 0], translate: ["0 0", "12px 0"] },
      { duration: 330, easing: "ease-in-out", fill: "forwards" },
    );
    void collapse.finished.then(add, add);
  }

  function removeTopic(index: number, button: HTMLButtonElement) {
    const remove = () => setSelectedTopics((previous) => previous.filter((topic) => topic !== index));
    const row = button.closest<HTMLElement>(".topic-row-shell");
    const content = button.closest<HTMLElement>(".topic-row");
    topicPicker.current?.querySelector("summary")?.focus({ preventScroll: true });
    if (!row || !content || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      remove();
      return;
    }
    row.inert = true;
    const rowExitDuration = 320;
    const rowExit = content.animate(
      { translate: ["0 0", "-100% 0"], opacity: [1, 0] },
      { duration: rowExitDuration, easing: "cubic-bezier(0.44, 0, 0.24, 1)", fill: "forwards" },
    );
    const collapse = row.animate(
      { gridTemplateRows: ["1fr", "0fr"] },
      { delay: rowExitDuration, duration: 240, easing: "ease-in-out", fill: "forwards" },
    );
    const articles = newsPanel.current?.querySelectorAll<HTMLElement>(`[data-news-topic="${index}"]`) ?? [];
    const exits = Array.from(articles).flatMap((article) => {
      article.inert = true;
      const slide = article.animate(
        [{ translate: "var(--news-slide-distance) 0", opacity: 0 }],
        { duration: 550, easing: "cubic-bezier(0.35, 0, 0.6, 1)", fill: "forwards" },
      );
      const shrink = article.closest(".news-row-shell")?.animate(
        { gridTemplateRows: ["1fr", "0fr"] },
        { duration: 440, delay: 120, easing: "ease-in-out", fill: "forwards" },
      );
      return shrink ? [slide.finished, shrink.finished] : [slide.finished];
    });
    void Promise.allSettled([rowExit.finished, collapse.finished, ...exits]).then(remove);
  }

  function deleteHabit(index: number) {
    const today = new Date();
    if (isPast(date, today)) return;
    archiveHabit((previous) => ({ ...previous, [index]: calendarDay(today) }));
    show(null);
  }

  function row(label: string, index: number) {
    const id = key + "h" + index;
    return (
      <div key={id} className="habit-row">
        <label className="check-row">
          <input
            type="checkbox"
            checked={!!done[id]}
            disabled={readOnly}
            onChange={(event) => {
              const today = new Date();
              if (isPast(date, today)) {
                tick(today);
                return;
              }
              const checked = event.currentTarget.checked;
              mark((previous) => ({ ...previous, [id]: checked }));
            }}
          />
          <span>{label}</span>
        </label>
        <button disabled={readOnly} aria-label={t("editNamed", { name: label })} onClick={() => show({ index })}>
          ✎
        </button>
      </div>
    );
  }
  if (!account || signedOut) {
    return (
      <main id="dayflow-content" className={`${activeTheme} signed-out`} {...palette}>
        <PageGlows />
        <section className="account-screen">
          <div className="account-screen-heading">
            <h1>DayFlow</h1>
            {languageButton}
          </div>
          {account ? (
            <>
              <p>{t("signInPrompt")}</p>
              <button type="button" className="add" onClick={() => setAccount({ ...account, signedIn: true })}>
                {t("signIn")}
              </button>
            </>
          ) : (
            <form className="account-registration" noValidate onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const name = String(fields.get("name") ?? "").trim();
              const birthday = String(fields.get("birthday") ?? "");
              if (!name || /\p{Decimal_Number}/u.test(name)) {
                setNameError(true);
                event.currentTarget.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
                return;
              }
              const profile = birthProfile(birthday, new Date());
              if (!profile || profile.age < minimumRegistrationAge) {
                setBirthError(true);
                return;
              }
              history.replaceState(null, "", location.pathname + location.search);
              setPage("");
              setBirthError(false);
              setNameError(false);
              setTheme("Aurora");
              setAppearance({});
              setAccount({ name, birthday, signedIn: true });
            }}>
              <h2>{t("createAccount")}</h2>
              <p>{t("localProfile")}</p>
              <label>
                {t("name")}
                <input name="name" autoComplete="given-name" maxLength={50} required
                  aria-invalid={nameError || undefined}
                  aria-describedby={nameError ? "registration-name-error" : undefined}
                  onInput={(event) => {
                    const input = event.currentTarget;
                    const clean = input.value.replace(/\p{Decimal_Number}/gu, "");
                    if (clean !== input.value) {
                      const cursor = input.value.slice(0, input.selectionStart ?? input.value.length)
                        .replace(/\p{Decimal_Number}/gu, "").length;
                      input.value = clean;
                      input.setSelectionRange(cursor, cursor);
                    }
                    if (clean.trim()) setNameError(false);
                  }} />
              </label>
              {nameError && <p className="registration-error" role="alert" id="registration-name-error">{t("invalidName")}</p>}
              <BirthDatePicker today={now} invalid={birthError} onChange={() => setBirthError(false)} />
              {birthError && <p role="alert" id="birth-error">{t("invalidBirthDate")}</p>}
              <button className="add">{t("createAccount")}</button>
            </form>
          )}
        </section>
      </main>
    );
  }

  return (
    <main
      id="dayflow-content"
      className={theme}
      {...palette}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
        if (menu === "hover" && !activeTransition.current && !event.target.closest("aside")) {
          setMenu("closed");
        }
        const card = event.target.closest<HTMLElement>("section, .greeting-clip > header");
        if (!card) return;
        const bounds = card.getBoundingClientRect();
        card.style.setProperty("--glow-x", `${event.clientX - bounds.left}px`);
        card.style.setProperty("--glow-y", `${event.clientY - bounds.top}px`);
      }}
    >
      <PageGlows />
      <aside
        className={open ? "open" : ""}
        data-sidebar={activeAppearance.sidebar ?? activeTheme}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") {
            setMenu((previous) => previous === "closed" ? "hover" : previous);
          }
        }}
        onPointerLeave={() => {
          if (sampleTarget || activeTransition.current) return;
          setMenu((previous) => previous === "pinned" ? previous : "closed");
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            setMenu("dismissed");
            menuButton.current?.focus();
          }
        }}
      >
        <button
          ref={menuButton}
          aria-expanded={open}
          aria-controls="theme-menu"
          aria-label={menu === "pinned" ? t("closeMenu") : open ? t("pinMenu") : t("openMenu")}
          onClick={() => setMenu(menu === "pinned" ? "dismissed" : "pinned")}
        >
          <span aria-hidden="true">☰</span>
        </button>
        <nav id="theme-menu" ref={menuContent} inert={!open}>
          <a className="menu-brand" href="#" aria-label={t("home")}>DayFlow</a>
          <div className="menu-pages">
            <a href="#" aria-current={homePage ? "page" : undefined}>
              {t("today")}
            </a>
            <a href="#calendar" aria-current={calendarPage ? "page" : undefined}>
              {t("calendar")}
            </a>
            {habits.length > 0 && <a href="#history" aria-current={historyPage ? "page" : undefined}>
              {t("history")}
            </a>}
            <a href="#saved" aria-current={savedPage ? "page" : undefined}>
              {t("savedNews")}
            </a>
          </div>
          <details className="settings-panel settings-disclosure">
            <summary>{t("theme")} <small>{theme}</small></summary>
            <div className="theme-options">
              {themes.map((value) => (
                <button key={value} type="button" aria-pressed={theme === value} onClick={() => changeTheme(value)}>
                  {value}
                </button>
              ))}
            </div>
          </details>
          <details className="settings-panel settings-disclosure personalization">
            <summary>{t("personalization")}</summary>
            <div className="settings-content">
              <AccentPicker label={t("buttonColor")} value={accent}
                onChange={(color) => setAppearance((previous) => ({ ...previous, accent: color }))}
                onSample={() => setSampleTarget("accent")}
              />
              <AccentPicker label={t("glowColor")} value={glowColor}
                onChange={(color) => setAppearance((previous) => ({ ...previous, glowColor: color }))}
                onSample={() => setSampleTarget("glowColor")}
              />
              <label className="glow-intensity">
                <span>{t("glowBrightness")} <output>{glowIntensity}%</output></span>
                <input type="range" min={0} max={100} step={1} value={glowIntensity} onChange={(event) => {
                  const intensity = event.currentTarget.valueAsNumber;
                  setAppearance((previous) => ({ ...previous, glowIntensity: intensity }));
                }} />
              </label>
              {(["hideGreeting", "hideGreetingImage"] as const).map((setting) => (
                <label key={setting} className="greeting-toggle">
                  <span>{t(setting)}</span>
                  <input type="checkbox" checked={!!appearance[setting]} onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setAppearance((previous) => ({ ...previous, [setting]: checked }));
                  }} />
                </label>
              ))}
              {(["background", "cards", "sidebar"] as const).map((part) => {
                const label = t(part);
                return (
                  <details key={part} className="palette-picker settings-disclosure" name="palette">
                    <summary aria-label={`${label}: ${appearance[part] ?? t("fromTheme")}`}>
                      <small>{label}</small>
                      <span>{appearance[part] ?? t("fromTheme")}</span>
                    </summary>
                    <ul>
                      {[undefined, ...themes].map((option) => (
                        <li key={option ?? "default"}>
                          <button type="button" aria-pressed={appearance[part] === option} onClick={() => {
                            const update = () => setAppearance((previous) => ({ ...previous, [part]: option }));
                            if (appearance[part] === option) return;
                            transitionView(activeTransition, update, part === "sidebar" ? "sidebar-theme-transition" : undefined);
                          }}>
                            {option ?? t("fromTheme")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
              <button type="button" className="reset-appearance" onClick={() => setAppearance({})}>{t("resetAppearance")}</button>
            </div>
          </details>
          <div className="menu-account">
            <span className="account-name">{account.name}</span>
            <small>
              <time dateTime={account.birthday}>
                {new Date(account.birthday + "T00:00:00").toLocaleDateString(locale)}
              </time>
            </small>
            {profile && <small>{t("age", { age: profile.age, sign: zodiacName(profile.signIndex, language) })}</small>}
            <button type="button" onClick={() => {
              setMenu("closed");
              setAccount({ ...account, signedIn: false });
            }}>
              {t("signOut")}
            </button>
            <button type="button" className="delete-account" onClick={() => setConfirmAccountDelete(true)}>
              {t("deleteAccount")}
            </button>
          </div>
          <div className="menu-footer">
            <small>{menu === "pinned" ? t("closeHint") : t("pinHint")}</small>
            <div className="menu-footer-actions">
              {hiddenHints.interests && (
                <button type="button" className="restore-hints" onClick={() => setHiddenHints({ interests: false })}>
                  {t("showHint")}
                </button>
              )}
              {languageButton}
            </div>
          </div>
        </nav>
      </aside>
      <div className={homePage ? "page-content page-content--home" : "page-content"}>
      {homePage && <>
      <div className="greeting-slot" data-hidden={!!appearance.hideGreeting} aria-hidden={!!appearance.hideGreeting}>
        <div className="greeting-clip">
          <header data-period={period} data-show-clock={!!appearance.hideGreetingImage}>
            <div className="sky-details" data-hidden={!!appearance.hideGreetingImage} aria-hidden="true"></div>
            <div className="greeting-copy">
              <h1>{title}{account ? `, ${account.name}` : ""}!</h1>
              {now.toLocaleDateString(locale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              <span className="greeting-time-small" aria-hidden={!!appearance.hideGreetingImage}>
                {" · "}<time>{greetingTime}</time>
              </span>
            </div>
            {appearance.hideGreetingImage && <time className="greeting-time">{greetingTime}</time>}
          </header>
        </div>
      </div>
      <div className="dashboard-cards">
      <section>
        <div>
          <h2>{t("habits")}</h2>
          <button className="add" disabled={readOnly} onClick={() => show({})}>
            {t("addHabit")}
          </button>
        </div>
        {readOnly && (
          <div className="habit-history">
            <small>{t("pastDay")}</small>
            <button type="button" onClick={() => {
              tick(new Date());
              select(null);
            }}>
              {t("today")}
            </button>
          </div>
        )}
        {visibleHabits.length > 0 && (
          <div className="habit-list">
            <div className="habit-list-content motion-clip">
              <small>
                {date.toLocaleDateString(locale)} · {t("habitCount", {
                  done: visibleHabits.filter(({ index }) => done[key + "h" + index]).length,
                  total: visibleHabits.length,
                })}
              </small>
              {visibleHabits.map(({ label, index }) => row(label, index))}
              <a href="#history" className="calendar-link history-link">{t("weeklyHistory")}</a>
            </div>
          </div>
        )}
      </section>
      <section>
        <div className="plan-heading">
          <h2>{t("dayPlan")}</h2>
          <div className="plan-actions">
            <a className="calendar-link" href="#calendar">{t("calendar")}</a>
            <button className="add" disabled={readOnly} onClick={planActions.add}>
              {t("addEntry")}
            </button>
          </div>
        </div>
        <div className="week">
          {weekdays.map((s, i) => {
            const d = shiftDay(date, monday + i);
            return (
              <button
                key={s}
                className={isPast(d, now) ? "past-day" : undefined}
                aria-pressed={activeDay === calendarDay(d)}
                aria-current={calendarDay(d) === calendarDay(now) ? "date" : undefined}
                onClick={() => chooseDay(d)}
              >
                {s}
                <br />
                {d.getDate()}
              </button>
            );
          })}
        </div>
        {readOnly && <small>{t("pastDay")}</small>}
        {!planNotes.length && <p>{t("emptyPlan", { date: date.toLocaleDateString(locale) })}</p>}
        <PlanEntryList notes={planNotes} actions={planActions} readOnly={readOnly} />
      </section>
      <section>
        <h2>{t("interests")}</h2>
        <div className="interest-hint" data-hidden={hiddenHints.interests} inert={hiddenHints.interests}>
          <div className="motion-clip">
            <div className="dismissible-hint">
              <small>{t("interestHint")}</small>
              <button type="button" aria-label={t("hideInterestHint")} onClick={() => {
                topicPicker.current?.querySelector("summary")?.focus({ preventScroll: true });
                setHiddenHints({ interests: true });
              }}>×</button>
            </div>
          </div>
        </div>
        <details
          ref={topicPicker}
          className="topic-picker"
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") closeTopicPicker(event.currentTarget, 120);
          }}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return;
            topicPickerExit.current?.cancel();
            topicPickerExit.current = null;
          }}
          onToggle={(event) => {
            if (event.currentTarget.open) return;
            topicPickerExit.current?.cancel();
            topicPickerExit.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !event.currentTarget.open) return;
            event.currentTarget.querySelector("summary")?.focus();
            closeTopicPicker(event.currentTarget);
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) closeTopicPicker(event.currentTarget);
          }}
        >
          <summary aria-disabled={!availableTopics.length} onClick={(event) => {
            if (!availableTopics.length) event.preventDefault();
          }}>
            <span className="topic-picker-icon" aria-hidden="true"></span>
            {availableTopics.length ? t("addTopic") : t("allTopicsAdded")}
            <span className="topic-picker-chevron" aria-hidden="true"></span>
          </summary>
          <ul onPointerMove={(event) => {
            if (event.pointerType !== "mouse") return;
            const list = event.currentTarget;
            const { left, top } = list.getBoundingClientRect();
            list.style.setProperty("--topic-glow-x", `${event.clientX - left}px`);
            list.style.setProperty("--topic-glow-y", `${event.clientY - top}px`);
          }}>
            {availableTopics.map(({ label, index }) => (
              <li key={index}>
                <button type="button" onClick={(event) => addTopic(index, event.currentTarget)}>
                  {label}
                  <span className="topic-picker-icon" aria-hidden="true"></span>
                </button>
              </li>
            ))}
          </ul>
        </details>
        {selectedTopics.map((i) => (
          <div key={i} className="topic-row-shell">
            <div className="motion-clip">
              <div className="topic-row">
                <span className="topic-name">{topics[i]}</span>
                <span className="topic-controls">
                  <strong className="topic-score">{interestScores[i].toLocaleString(locale, { minimumFractionDigits: 1 })}</strong>
                  <span className="topic-actions">
                    <span className="topic-action-buttons">
                      <button
                        className="interest-action reset-topic"
                        aria-label={t("resetTopic", { topic: topics[i] })}
                        aria-disabled={!feedbackTopics.has(i)}
                        onClick={() => {
                          if (!feedbackTopics.has(i)) return;
                          like((previous) => Object.fromEntries(Object.entries(previous).filter(([, topic]) => topic !== i)));
                          dislike((previous) => Object.fromEntries(Object.entries(previous).filter(([, topic]) => topic !== i)));
                          setBookmarkSignals((previous) => Object.fromEntries(Object.entries(previous).filter(([, topic]) => topic !== i)));
                        }}
                      >
                        {t("reset")}
                      </button>
                      <button
                        type="button"
                        className="remove-topic"
                        aria-label={t("removeTopic", { topic: topics[i] })}
                        onClick={(event) => removeTopic(i, event.currentTarget)}
                      />
                    </span>
                  </span>
                </span>
              </div>
            </div>
          </div>
        ))}
        <button
          className="reset-interests"
          onClick={(event) => {
            like({});
            dislike({});
            setBookmarkSignals({});
            const button = event.currentTarget;
            button.getAnimations().forEach((animation) => animation.cancel());
            const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
            button.animate(
              { backgroundColor: ["var(--accent)", "var(--t)"], color: ["var(--accent-ink)", "currentColor"] },
              { duration: reducedMotion ? 150 : 850, easing: "ease-out" },
            );
          }}
        >
          {t("resetInterests")}
        </button>
      </section>
      <section ref={newsPanel} className="news-panel">
        <div className="news-heading">
          <h2>{t("newsForYou")}</h2>
          <button type="button" disabled={refreshing || !selectedTopics.length} onClick={() => requestRefresh((version) => version + 1)}>
            {t("refresh")}
          </button>
        </div>
        <small role="status">
          {!selectedTopics.length
            ? t("chooseInterests")
            : refreshing
            ? t("loadingNews")
            : lastRefresh
              ? t("newsChecked", { time: lastRefresh.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) })
              : t("newsFailed")}
        </small>
        {unavailable.length > 0 && (
          <div className="news-row-shell">
            <div className="motion-clip">
              <p className="news-source-status" role="status">
                {t("unavailableTopics", { topics: unavailable.map((topic) => topics[topic]).join(", ") })}
              </p>
            </div>
          </div>
        )}
        {recommendNews(news.filter(({ topic }) => selectedTopics.includes(topic)), interestScores, dislikes)
          .map(({ id, topic, title: originalTitle, url, published, image }) => {
            const title = id.startsWith("demo:") ? newsTopics[topic].demo[language] : originalTitle;
            const bookmarked = bookmarks.some((item) => item.id === id);
            return (
              <div key={id} className="news-row-shell">
                <div className="motion-clip">
                  <article className="news-row" data-news-topic={topic}>
                    <span className={`news-art news-art--${topic % 3}`} aria-hidden="true">
                      {image && (
                        <img key={image} src={`/api/news-cover?url=${encodeURIComponent(image)}`} alt="" loading="lazy" referrerPolicy="no-referrer"
                          onError={(event) => { event.currentTarget.hidden = true; }} />
                      )}
                    </span>
                    <div className="news-copy">
                      {url ? (
                        <a className="news-title" href={url} target="_blank" rel="noopener noreferrer">
                          {title} <span aria-hidden="true">↗</span>
                        </a>
                      ) : <strong>{title}</strong>}
                      <small>
                        {topics[topic]} · {url ? t("habr") : t("demo")}
                        {published && ` · ${published.toLocaleDateString(locale, { day: "numeric", month: "short" })}`}
                      </small>
                      <small className="news-reason">
                        {Object.hasOwn(dislikes, id) ? t("notInterestedReason") : t("selectedTopic")} ·{" "}
                        {t("topicWeight", { score: interestScores[topic].toLocaleString(locale, { minimumFractionDigits: 1 }) })}
                      </small>
                    </div>
                    <div className="news-actions">
                      {url && (
                        <button
                          type="button"
                          className="bookmark-action"
                          aria-label={t(bookmarked ? "removeNamedBookmark" : "saveNamedArticle", { title })}
                          title={bookmarked ? t("removeBookmark") : t("saveArticle")}
                          aria-pressed={bookmarked}
                          onClick={() => {
                            if (bookmarked) removeBookmark(id);
                            else {
                              setBookmarks((previous) => [{ id, topic, title, url }, ...previous]);
                              setBookmarkSignals((previous) => ({ ...previous, [id]: topic }));
                            }
                          }}
                        >
                          <span className="bookmark-icon" aria-hidden="true"></span>
                        </button>
                      )}
                      <button
                        className="interest-action"
                        aria-label={t("likeArticle", { title })}
                        aria-pressed={Object.hasOwn(likes, id)}
                        onClick={() => reactToNews(id, topic, true)}
                      >
                        <span aria-hidden="true">{Object.hasOwn(likes, id) ? "♥" : "♡"}</span>
                        {" "}{t("like")}
                      </button>
                      <button
                        type="button"
                        className="interest-action news-dislike"
                        aria-label={t("dislikeArticle", { title })}
                        aria-pressed={Object.hasOwn(dislikes, id)}
                        onClick={() => reactToNews(id, topic, false)}
                      >
                        {t("notInterested")}
                      </button>
                    </div>
                  </article>
                </div>
              </div>
            );
          })}
        <a className="news-all" href="https://habr.com/ru/articles/" target="_blank" rel="noopener noreferrer">
          {t("readAllNews")} <span aria-hidden="true">→</span>
        </a>
      </section>
      <DayCard
        date={now}
        profile={profile}
        result={dayPlay[todayKey]}
        onPlay={(update) => setDayPlay((previous) => ({
          ...previous,
          [todayKey]: update(previous[todayKey] ?? {}),
        }))}
      />
      </div>
      </>}
      {calendarPage && <CalendarPage date={date} today={now} notes={calendarNotes}
        onSelect={chooseDay} actions={planActions} onMonthTransition={slideCalendar} />}
      {historyPage && <HabitHistory
        habitsOn={(date) => {
          const dateKey = date.toLocaleDateString("ru");
          return habitsForDay(calendarDay(date)).map(({ index, label }) => ({
            index, label, done: !!done[dateKey + "h" + index],
          }));
        }}
        entries={calendarNotes} selected={activeDay} today={now} onSelect={chooseDay}
        onWeekTransition={slideCalendar}
      />}
      {savedPage && <section className="saved-news">
        <a className="app-brand" href="#" aria-label={t("home")}>DayFlow</a>
        <h1>{t("savedNews")}</h1>
        {!bookmarks.length && <p>{t("noSavedNews")}</p>}
        <ul>
          {bookmarks.map(({ id, topic, title, url }) => (
            <li key={id}>
              <span className="news-copy">
                <a className="news-title" href={url} target="_blank" rel="noopener noreferrer">
                  {title} <span aria-hidden="true">↗</span>
                </a>
                <small>{topics[topic]} · {t("habr")}</small>
              </span>
              <button
                type="button"
                aria-label={t("removeNamedBookmark", { title })}
                onClick={() => removeBookmark(id)}
              >×</button>
            </li>
          ))}
        </ul>
      </section>}
      </div>
      {confirmAccountDelete && (
        <dialog
          className="account-dialog"
          aria-labelledby="delete-account-title"
          aria-describedby="delete-account-description"
          ref={(element) => { if (element && !element.open) element.showModal(); }}
          onCancel={() => setConfirmAccountDelete(false)}
        >
          <h2 id="delete-account-title">{t("deleteAccountQuestion")}</h2>
          <p id="delete-account-description">
            {t("deleteAccountDetails")}
          </p>
          <div className="account-dialog-actions">
            <button type="button" autoFocus onClick={() => setConfirmAccountDelete(false)}>{t("cancel")}</button>
            <button type="button" className="delete-account" onClick={() => {
              setAccount(null);
              setTheme("Aurora");
              setAppearance({});
              setCalendarNotes([]);
              setHabits([]);
              archiveHabit({});
              mark({});
              like({});
              dislike({});
              setDayPlay({});
              setSelectedTopics([]);
              setBookmarks([]);
              setBookmarkSignals({});
              setNews([]);
              setConfirmAccountDelete(false);
            }}>{t("deleteAccount")}</button>
          </div>
        </dialog>
      )}
      <PlanEntryDialog date={date} draft={planDraft} setDraft={setPlanDraft}
        deleteTarget={planDelete} setDeleteTarget={setPlanDelete} setNotes={setCalendarNotes} />
      {edit !== null && (
        <dialog
          className="habit-dialog"
          onPointerMove={trackDialogGlow}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isPast(date)) {
                show(null);
                return;
              }
              const fields = new FormData(e.currentTarget);
              const label = String(fields.get("name")).trim();
              if (!label) return;
              setHabits((previous) =>
                editedIndex === undefined
                  ? [...previous, { label, startsOn: activeDay }]
                  : previous.map((habit, index) =>
                    index === editedIndex && label !== habitLabel(habit, index, language) ? { ...habit, label } : habit,
                  ),
              );
              show(null);
            }}
          >
            <h2>{editedIndex === undefined ? t("newHabit") : t("editHabit")}</h2>
            <input
              required
              autoFocus
              name="name"
              aria-label={t("habitName")}
              placeholder={t("habitName")}
              maxLength={70}
              defaultValue={editedIndex === undefined ? "" : habitLabel(habits[editedIndex], editedIndex, language)}
            />
            <div>
              {editedIndex !== undefined && (
                <button type="button" className="delete-habit" disabled={readOnly} onClick={() => deleteHabit(editedIndex)}>
                  {t("delete")}
                </button>
              )}
              <button type="button" onClick={() => show(null)}>
                {t("cancel")}
              </button>
              <button className="add" disabled={readOnly}>{t("save")}</button>
            </div>
          </form>
        </dialog>
      )}
      {sampleTarget && (
        <PageEyedropper onPreview={setSamplePreview} onFinish={(color) => {
          if (color) setAppearance((previous) => ({ ...previous, [sampleTarget]: color }));
          setSamplePreview(null);
          setSampleTarget(null);
        }} />
      )}
    </main>
  );
}
function DayFlow() {
  const [language, setLanguage] = saved<Language>("language", "ru", (stored) => stored === "en" ? "en" : "ru");
  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <LanguageContext.Provider value={getLocale(language)}>
      <App switchLanguage={() => setLanguage((current) => current === "ru" ? "en" : "ru")} />
      <PageScrollbar />
    </LanguageContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(<DayFlow />);

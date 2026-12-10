import { useEffect, useId, useRef, useState, type Dispatch, type PointerEvent, type SetStateAction } from "react";
import { useLanguage } from "../../i18n";
import { calendarDay } from "./calendar";
import { isClockTime, TimePicker } from "../../components/time-picker";

const colors = {
  blue: { value: "#6ba7fd" },
  green: { value: "#70cc9d" },
  yellow: { value: "#efcb71" },
  pink: { value: "#ed93c1" },
  purple: { value: "#ad91f0" },
};
type NoteColor = keyof typeof colors;
export type CalendarNote = { id: string; day: number; text: string; color: NoteColor; time?: string; title?: string; done?: boolean };
export type SetNotes = Dispatch<SetStateAction<CalendarNote[]>>;

export function trackDialogGlow(event: PointerEvent<HTMLDialogElement>) {
  if (event.pointerType !== "mouse") return;
  const dialog = event.currentTarget;
  const { left, top } = dialog.getBoundingClientRect();
  dialog.style.setProperty("--note-glow-x", `${event.clientX - left}px`);
  dialog.style.setProperty("--note-glow-y", `${event.clientY - top}px`);
}

export function loadPlanEntries(): CalendarNote[] {
  const notes: CalendarNote[] = JSON.parse(localStorage.getItem("df:calendarNotes") ?? "[]");
  const tasks: Record<string, (string | { label: string; time?: string } | null)[]> =
    JSON.parse(localStorage.getItem("df:tasks") ?? "{}");
  const done: Record<string, boolean> = JSON.parse(localStorage.getItem("df:done") ?? "{}");
  return [...notes, ...Object.entries(tasks).flatMap(([date, entries]) => {
    const [day, month, year] = date.split(".");
    const dateKey = Number(year + month + day);
    if (!Number.isFinite(dateKey)) return [];
    return entries.flatMap((entry, index) => {
      if (entry === null) return [];
      const task = typeof entry === "string" ? { label: entry } : entry;
      return [{
        id: "task:" + date + ":" + index,
        day: dateKey,
        title: task.label,
        text: "",
        color: "blue" as const,
        time: task.time,
        done: !!done[date + "t" + index],
      }];
    });
  })];
}

export function calendarNoteColor(note: CalendarNote) {
  return colors[note.color].value;
}

export type PlanActions = {
  add: () => void;
  edit: (note: CalendarNote) => void;
  remove: (note: CalendarNote) => void;
  toggle: (note: CalendarNote) => void;
};

function PlanEntryActions({ note, actions }: { note: CalendarNote; actions: PlanActions }) {
  const { t } = useLanguage();
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const open = phase === "open";
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("closed"), 500);
    return () => window.clearTimeout(timer);
  }, [phase]);
  function closeActions() {
    if (!open) return;
    setPhase(matchMedia("(prefers-reduced-motion: reduce)").matches ? "closed" : "closing");
  }
  return (
    <div className="calendar-note-actions" data-open={open} data-trigger-hidden={phase !== "closed"}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setPhase("open");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") closeActions();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closeActions();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          closeActions();
          trigger.current?.focus();
        }
      }}>
      <button ref={trigger} type="button" className="entry-actions-trigger"
        aria-label={t("entryActions", { name: note.title || note.text })}
        aria-expanded={open} aria-controls={id} onClick={(event) => {
          if (event.nativeEvent instanceof PointerEvent && event.nativeEvent.pointerType === "mouse") {
            setPhase("open");
          } else {
            if (open) closeActions();
            else setPhase("open");
          }
        }}>
        <span aria-hidden="true"></span>
      </button>
      <div id={id} className="entry-actions-popover" inert={!open}>
        <div className="entry-actions-buttons">
        <button type="button" className="delete-habit" onClick={() => {
          trigger.current?.focus();
          closeActions();
          actions.remove(note);
        }}>{t("delete")}</button>
        <button type="button" onClick={() => {
          trigger.current?.focus();
          closeActions();
          actions.edit(note);
        }}>{t("edit")}</button>
        </div>
      </div>
    </div>
  );
}

export function PlanEntryList({ notes, actions, readOnly }: {
  notes: CalendarNote[];
  actions: PlanActions;
  readOnly: boolean;
}) {
  const sortedNotes = [...notes].sort((a, b) => (a.time || "24:00").localeCompare(b.time || "24:00"));

  return (
    <ul className="calendar-notes">
      {sortedNotes.map((note) => (
        <li key={note.id} style={{ borderColor: calendarNoteColor(note) }}>
          <label className="check-row">
            <input type="checkbox" checked={!!note.done} disabled={readOnly} onChange={() => actions.toggle(note)} />
            <span>
              {note.time && <time dateTime={note.time}>{note.time} </time>}
              {note.title
                ? <><strong>{note.title}</strong>{note.text && <span className="calendar-note-text">{note.text}</span>}</>
                : note.text}
            </span>
          </label>
          {!readOnly && <PlanEntryActions note={note} actions={actions} />}
        </li>
      ))}
    </ul>
  );
}

export function PlanEntryDialog({ date, draft, setDraft, deleteTarget, setDeleteTarget, setNotes }: {
  date: Date;
  draft: CalendarNote | null;
  setDraft: Dispatch<SetStateAction<CalendarNote | null>>;
  deleteTarget: CalendarNote | null;
  setDeleteTarget: Dispatch<SetStateAction<CalendarNote | null>>;
  setNotes: SetNotes;
}) {
  const { locale, t } = useLanguage();
  const noteDialog = useRef<HTMLDialogElement>(null);

  function closeNote() {
    if (!noteDialog.current || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDraft(null);
      return;
    }
    noteDialog.current.dataset.closing = "true";
    noteDialog.current.inert = true;
  }

  return (
    <>
    {draft && (
      <dialog className="calendar-note-dialog" aria-labelledby="note-title"
        ref={(element) => {
          noteDialog.current = element;
          if (element && !element.open) element.showModal();
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeNote();
        }}
        onPointerMove={trackDialogGlow}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && event.animationName === "calendar-note-out") {
            setDraft(null);
          }
        }}>
        <form onSubmit={(event) => {
          event.preventDefault();
          const text = draft.text.trim();
          const title = draft.title?.trim();
          if (draft.day < calendarDay(new Date())) return;
          if ((!text && !title) || (draft.time && !isClockTime(draft.time))) return;
          const note = { ...draft, title: title || undefined, text, time: draft.time || undefined, id: draft.id || crypto.randomUUID() };
          setNotes((previous) => draft.id
            ? previous.map((item) => item.id === draft.id ? note : item)
            : [...previous, note]);
          closeNote();
        }}>
          <h2 id="note-title">{draft.id ? t("editEntry") : t("newEntry")}</h2>
          <p>{date.toLocaleDateString(locale)}</p>
          <input className="calendar-note-title" autoFocus aria-label={t("entryTitleLabel")} placeholder={t("entryTitle")} maxLength={100}
            value={draft.title ?? ""} onChange={(event) => setDraft({ ...draft, title: event.currentTarget.value })} />
          <textarea aria-label={t("entryText")} placeholder={t("entryText")} maxLength={500}
            value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.currentTarget.value })} />
          <TimePicker manual value={draft.time ?? ""} onChange={(change) => {
            setDraft((previous) => previous && {
              ...previous,
              time: typeof change === "function" ? change(previous.time ?? "") : change,
            });
          }} />
          <fieldset className="calendar-note-colors">
            <legend>{t("color")}</legend>
            {(Object.keys(colors) as NoteColor[]).map((color) => (
              <label key={color}>
                <input type="radio" name="note-color" aria-label={t(color)}
                  checked={draft.color === color}
                  style={{ backgroundColor: colors[color].value }}
                  onChange={() => setDraft({ ...draft, color })} />
              </label>
            ))}
          </fieldset>
          <div>
            {draft.id && <button type="button" className="delete-habit" onClick={() => setDeleteTarget(draft)}>{t("delete")}</button>}
            <button type="button" onClick={closeNote}>{t("cancel")}</button>
            <button className="add" disabled={!draft.text.trim() && !draft.title?.trim()}>{t("save")}</button>
          </div>
        </form>
      </dialog>
    )}
    {deleteTarget && (
      <dialog className="calendar-note-dialog" aria-labelledby="delete-note-title"
        ref={(element) => { if (element && !element.open) element.showModal(); }}
        onCancel={() => setDeleteTarget(null)}>
        <h2 id="delete-note-title">{t("deleteEntryQuestion")}</h2>
        <p>{t("deleteEntryDetails")}</p>
        <div className="account-dialog-actions">
          <button type="button" autoFocus onClick={() => setDeleteTarget(null)}>{t("cancel")}</button>
          <button type="button" className="delete-habit" onClick={() => {
            if (deleteTarget.day >= calendarDay(new Date())) {
            setNotes((previous) => previous.filter((note) => note.id !== deleteTarget.id));
          }
            setDeleteTarget(null);
            if (draft?.id === deleteTarget.id) closeNote();
          }}>{t("delete")}</button>
        </div>
      </dialog>
    )}
    </>
  );
}

import { useLanguage } from "../i18n";
import { calendarDay, zodiacName } from "../features/calendar/calendar";

const prompts = [
  { ru: "Я могу сделать один небольшой шаг и на этом остановиться.", en: "I can take one small step and stop there." },
  { ru: "Я оставляю в расписании место для отдыха.", en: "I make room for rest in my schedule." },
  { ru: "Я могу передумать, если узнаю что-то новое.", en: "I can change my mind when I learn something new." },
  { ru: "Мне достаточно начать с того, что сейчас под рукой.", en: "I can start with what I have right now." },
  { ru: "Я замечаю, что получилось, даже если план изменился.", en: "I notice what went well, even when the plan changed." },
  { ru: "Я могу спокойно попросить о помощи.", en: "I can ask for help when I need it." },
  { ru: "Одна завершённая задача важнее длинного списка.", en: "One finished task matters more than a long list." },
];
const horoscopes = [
  { ru: "Попробуйте начать с дела, которое обычно откладываете на вечер.", en: "Try starting with something you usually put off until the evening." },
  { ru: "Выделите время на разговор, который давно хотелось продолжить.", en: "Make time for a conversation you have wanted to pick up again." },
  { ru: "Оставьте немного свободного времени для незапланированных идей.", en: "Leave a little free time for unexpected ideas." },
  { ru: "Проверьте, какие планы всё ещё актуальны, а какие можно отложить.", en: "Review which plans still matter and which can wait." },
  { ru: "Возьмите паузу между задачами и смените обстановку.", en: "Take a break between tasks and change your surroundings." },
  { ru: "Дайте себе время закончить старое дело, прежде чем начинать новое.", en: "Give yourself time to finish something before starting something new." },
  { ru: "Присмотритесь к повседневной привычке, которую можно сделать удобнее.", en: "Look for an everyday habit you could make easier." },
  { ru: "Сегодня можно попробовать другой порядок привычных дел.", en: "Try doing your usual tasks in a different order today." },
];

const tarot = [
  { ru: ["Шут", "Оставьте место для любопытства."], en: ["The Fool", "Leave room for curiosity."] },
  { ru: ["Маг", "Попробуйте применить то, чему уже научились."], en: ["The Magician", "Try putting something you have learned into practice."] },
  { ru: ["Жрица", "Возьмите время на размышление."], en: ["The High Priestess", "Take some time to reflect."] },
  { ru: ["Императрица", "Уделите внимание тому, что хотите вырастить."], en: ["The Empress", "Give attention to what you want to grow."] },
  { ru: ["Император", "Определите, что поможет держать план."], en: ["The Emperor", "Work out what will help you stick to your plan."] },
  { ru: ["Иерофант", "Задайте вопрос человеку, чьему опыту доверяете."], en: ["The Hierophant", "Ask someone whose experience you trust."] },
  { ru: ["Влюблённые", "Подумайте, какой выбор соответствует вашим ценностям."], en: ["The Lovers", "Consider which choice fits your values."] },
  { ru: ["Колесница", "Выберите направление и сделайте первый шаг."], en: ["The Chariot", "Choose a direction and take the first step."] },
  { ru: ["Сила", "Проверьте, поможет ли спокойный подход."], en: ["Strength", "See whether a calmer approach helps."] },
  { ru: ["Отшельник", "Найдите немного времени без отвлечений."], en: ["The Hermit", "Find a little time without distractions."] },
  { ru: ["Колесо Фортуны", "Оставьте в плане запас на изменения."], en: ["Wheel of Fortune", "Leave room in your plans for change."] },
  { ru: ["Справедливость", "Взвесьте доводы обеих сторон."], en: ["Justice", "Weigh the arguments on both sides."] },
  { ru: ["Повешенный", "Взгляните на ситуацию с другой стороны."], en: ["The Hanged Man", "Look at the situation from a different angle."] },
  { ru: ["Смерть", "Подумайте, что давно пора завершить."], en: ["Death", "Think about what is ready to come to an end."] },
  { ru: ["Умеренность", "Найдите удобный темп."], en: ["Temperance", "Find a pace that feels comfortable."] },
  { ru: ["Дьявол", "Заметьте, какая привычка ограничивает ваш выбор."], en: ["The Devil", "Notice which habit limits your choices."] },
  { ru: ["Башня", "Прикиньте, что сделаете, если план изменится."], en: ["The Tower", "Consider what you will do if the plan changes."] },
  { ru: ["Звезда", "Назовите то, чего ждёте с интересом."], en: ["The Star", "Name something you are looking forward to."] },
  { ru: ["Луна", "Проверьте предположения перед решением."], en: ["The Moon", "Check your assumptions before making a decision."] },
  { ru: ["Солнце", "Заметьте, что доставило вам радость."], en: ["The Sun", "Notice what brought you joy."] },
  { ru: ["Суд", "Подведите промежуточный итог."], en: ["Judgement", "Take stock of how things are going."] },
  { ru: ["Мир", "Отметьте дело, которое удалось закончить."], en: ["The World", "Celebrate something you managed to finish."] },
];

export type DayPlay = { card?: number; dice?: number };

export function DayCard({ date, profile, result, onPlay }: {
  date: Date;
  profile: { signIndex: number } | null;
  result: DayPlay | undefined;
  onPlay: (update: (previous: DayPlay) => DayPlay) => void;
}) {
  const { language, locale, t } = useLanguage();
  const day = calendarDay(date);
  const card = result?.card === undefined ? undefined : tarot[result.card]?.[language];
  return (
    <section className="day-card">
      <h2>{t("dailyFun")}</h2>
      <small>{date.toLocaleDateString(locale, { day: "numeric", month: "long" })} · {t("entertainment")}</small>
      <div className="day-reading">
        <h3>{t("affirmation")}</h3>
        <p>{prompts[day % prompts.length][language]}</p>
        <h3>{t("horoscope")}{profile && ` · ${zodiacName(profile.signIndex, language)}`}</h3>
        <p>{profile ? horoscopes[(day + profile.signIndex) % horoscopes.length][language] : t("horoscopeBirthDate")}</p>
      </div>
      <div className="day-play">
        <div>
          <h3>{t("tarot")}</h3>
          <small>{t("tarotRule")}</small>
          <button type="button" disabled={!!card} onClick={() => {
            const drawn = Math.floor(Math.random() * tarot.length);
            onPlay((previous) => previous.card === undefined ? { ...previous, card: drawn } : previous);
          }}>{t("drawCard")}</button>
          {card && <p role="status"><strong>{card[0]}</strong> · {card[1]}</p>}
        </div>
        <div>
          <h3>{t("dice")}</h3>
          <small>{t("diceRule")}</small>
          <button type="button" onClick={() => {
            const dice = Math.floor(Math.random() * 6) + 1;
            onPlay((previous) => ({ ...previous, dice }));
          }}>{t("rollDice")}</button>
          {result?.dice && <p role="status">{t("diceResult", { number: result.dice })}</p>}
        </div>
      </div>
    </section>
  );
}

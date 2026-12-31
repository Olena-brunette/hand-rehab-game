// Ukrainian interface texts: the single shared dictionary of user-visible strings (AC-1, ADR 0007).
// A value is a string with optional `{name}` params, or Ukrainian plural forms selected by the `count` param.

/** Plural forms for `Intl.PluralRules('uk')` categories. */
export interface PluralForms {
  readonly one: string;
  readonly few: string;
  readonly many: string;
  readonly other: string;
}

export type Message = string | PluralForms;

export const uk = {
  // App and station (AC-1, AC-2)
  'app.title': 'Космічна майстерня',
  'station.repair.none': 'Станцію ще не відремонтовано',
  'station.repair.restored': {
    one: 'Відновлено {count} рівень станції',
    few: 'Відновлено {count} рівні станції',
    many: 'Відновлено {count} рівнів станції',
    other: 'Відновлено {count} рівня станції',
  },
  'station.rooms': 'Відсіки станції',
  'station.start': 'Почати ремонт',
  'station.continue': 'Продовжити ремонт',
  'station.history': 'Історія',
  'station.settings': 'Налаштування',
  'station.checkTask': 'Перевірочне завдання (тестовий режим)',

  // Rooms (AC-2, AC-3)
  'room.plata': 'Плата',
  'room.pult': 'Пульт керування',
  'room.energokontakty': 'Енергоконтакти',
  'room.manipuliator': 'Маніпулятор',
  'room.vantazhnyi': 'Вантажний відсік',
  'room.level': 'Рівень {level}',
  'room.underRepair': 'Ремонтується',
  'room.icon': 'Значок відсіку «{room}»',

  // Room "under repair" screen (AC-3)
  'roomRepair.message':
    'Цей відсік ще ремонтують. Гра тут з’явиться згодом, а поки можна зазирнути до інших відсіків.',

  // Navigation (AC-3, AC-4, AC-11)
  'nav.back': 'Назад',
  'nav.toStation': 'До станції',

  // Game frame (AC-4, AC-6, AC-16)
  'frame.progress': 'Готово: {done} з {total}',
  'frame.level': 'Рівень {level}',
  'frame.start': 'Почати',
  'frame.continue': 'Продовжити',
  'frame.startHint': 'Щоб почати, натисни «Почати».',
  'frame.continueHint': 'Щоб продовжити, натисни «Продовжити».',
  'frame.pause': 'Пауза',
  'frame.repeat': 'Повторити',
  'frame.nextLevel': 'Наступний рівень',
  'frame.resetLevel': 'Почати з першого рівня',
  'frame.completed': 'Чудова робота! Завдання виконано.',
  'frame.interrupted': 'Завдання чекає на тебе. Можна продовжити з того самого місця.',

  // Pause screen (AC-5, AC-16)
  'pause.heading': 'Пауза',
  'pause.rest': 'Відпочинь скільки потрібно.',
  'pause.resume': 'Продовжити',

  // Pain/fatigue reminder (AC-5, A-7): calm, number-free
  'reminder.title': 'Бережи руку',
  'reminder.text':
    'Якщо з’явився біль або втома, зупинись і відпочинь. Ця гра лише доповнює програму вправ, узгоджену з твоїм фахівцем.',
  'reminder.close': 'Зрозуміло',

  // Dialogs (AC-4, AC-8)
  'dialog.reset.title': 'Почати з першого рівня?',
  'dialog.reset.text': 'Гра «{game}» почнеться з рівня 1. Історія залишиться збереженою.',
  'dialog.reset.confirm': 'Скинути рівень',
  'dialog.reset.cancel': 'Не скидати',
  'dialog.repeat.title': 'Почати завдання знову?',
  'dialog.repeat.text': 'Поступ у цьому завданні буде скинуто, рівень не зміниться.',
  'dialog.repeat.confirm': 'Почати знову',
  'dialog.repeat.cancel': 'Продовжити завдання',

  // Notices (AC-10)
  'notice.icon': 'Увага',
  'notice.dismiss': 'Закрити повідомлення',
  'notice.storageUnavailable':
    'Не вдається зберігати поступ на цьому пристрої. Грати можна, але після закриття сторінки поступ не збережеться.',
  'notice.writeFailed': 'Не вдалося зберегти останні зміни. Гра триває, збереження буде повторено.',
  'notice.readFailed':
    'Частину збережених даних не вдалося прочитати. Їх відкладено окремо, нічого не видалено.',
  'notice.unsupportedVersion':
    'Збережені дані створені новішою версією гри. Їх не змінено, а зараз гра працює без збереження.',

  // History (AC-11)
  'history.title': 'Історія',
  'history.empty': 'Тут з’являтимуться завершені завдання. Почни ремонт, коли захочеш.',
  'history.entry': '{game}, рівень {level}',

  // Settings (AC-11, A-5)
  'settings.title': 'Налаштування',
  'settings.statement': 'Ця гра доповнює, але не замінює програму вправ, узгоджену з твоїм фахівцем.',
  'settings.reducedMotion': 'Зменшити анімацію',
  'settings.reducedMotionHint': 'Типово відповідає налаштуванням пристрою.',

  // Test mode (AC-14, A-1)
  'testMode.marker': 'ТЕСТОВИЙ РЕЖИМ',
  'check.name': 'Перевірочне завдання',
  'check.task': 'Тестове завдання: зроби 3 кроки',
  'check.step': 'Зробити крок',
} as const satisfies Record<string, Message>;

export type MessageKey = keyof typeof uk;

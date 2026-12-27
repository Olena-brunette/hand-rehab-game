// The common game frame (AC-4, AC-6; contracts/game-module.md "Frame layout", "Pinned frame metrics", input-source.md).
// Stacked (< 620 px container): fixed header «Назад» · progress · pause, scrolling middle (title row, task text, field slot),
// fixed footer (FrameControls). Wide (>= 620 px): a 240 px control column (marker in sim, «Назад» · pause, state controls,
// reset group, «До станції») and the field column, whose sticky title row ends with the progress.
// The frame subscribes to the InputSource and dispatches every event as one `INPUT`; the field's own buttons feed the same path.
import { useEffect, useRef, type ReactElement } from 'react';

import { useApp } from '../../app/AppProvider';
import type { AppEvent } from '../../domain/app-state';
import type { GameModule, InputEvent } from '../../domain/game-module';
import type { GameId, MessageRef } from '../../domain/ids';
import type { ActiveTask } from '../../domain/lifecycle';
import { t } from '../../i18n/t';
import { newTaskId } from '../../platform/ids';
import { newSeed } from '../../platform/seed';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { restoreFocus, useScreenFocus } from '../focus';
import { FrameControls, type FrameAction } from './FrameControls';
import styles from './GameFrame.module.css';
import { PauseScreen } from './PauseScreen';

export interface FrameFieldProps {
  readonly disabled: boolean;
  readonly reducedMotion: boolean;
  onInput(e: InputEvent): void;
}

/** A game module as the frame renders it, with the module's generic types erased. */
export interface FrameModule {
  readonly nameKey: MessageRef;
  /** Short task text, or null if the stored task does not belong to this module. */
  taskText(task: ActiveTask): MessageRef | null;
  renderField(task: ActiveTask, props: FrameFieldProps): ReactElement | null;
}

export function toFrameModule<C, S, Settings>(module: GameModule<C, S, Settings>): FrameModule {
  const { Field } = module;
  return {
    nameKey: module.nameKey,
    taskText(task) {
      const { challenge, taskState } = task;
      if (!module.isChallenge(challenge) || !module.isTaskState(taskState, challenge)) return null;
      return module.taskText(challenge, taskState);
    },
    renderField(task, props) {
      const { challenge, taskState } = task;
      if (!module.isChallenge(challenge) || !module.isTaskState(taskState, challenge)) return null;
      return <Field challenge={challenge} state={taskState} {...props} />;
    },
  };
}

function fresh(): { taskId: string; seed: number } {
  return { taskId: newTaskId(), seed: newSeed() };
}

/** Minimal non-modal pain/fatigue reminder (AC-5); the full ReminderCard comes with T-055. */
function Reminder({ onClose }: { readonly onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  return (
    <section role="region" aria-labelledby="reminder-title" className={styles.reminder}>
      <h2 id="reminder-title" className={styles.reminderTitle}>
        {t('reminder.title')}
      </h2>
      <p className={styles.text}>{t('reminder.text')}</p>
      <Button ref={closeRef} variant="primary" label={t('reminder.close')} onClick={onClose} />
    </section>
  );
}

export function GameFrame() {
  const { state, dispatch, frameModules, input, testMode } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fieldSlotRef = useRef<HTMLDivElement>(null);
  const gameId: GameId | null = state.screen.gameId;
  useScreenFocus(`game:${gameId ?? ''}`, headingRef);

  // One subscription per shown game: each InputSource event becomes exactly one INPUT (contracts/input-source.md).
  useEffect(() => {
    if (input === null || gameId === null) return undefined;
    return input.subscribe((e) => {
      dispatch({ type: 'INPUT', gameId, input: e, at: new Date().toISOString() });
    });
  }, [input, gameId, dispatch]);

  // Focus restore when the reminder closes (contracts/game-module.md "Focus restore").
  const reminderWasOpen = useRef(state.reminderOpen);
  useEffect(() => {
    const was = reminderWasOpen.current;
    reminderWasOpen.current = state.reminderOpen;
    if (was && !state.reminderOpen)
      restoreFocus({ opener: null, fieldSlot: fieldSlotRef.current, heading: headingRef.current });
  }, [state.reminderOpen]);

  const task = gameId === null ? null : (state.games[gameId]?.activeTask ?? null);
  const module = task === null ? undefined : frameModules[task.moduleId];

  if (gameId === null || task === null || module === undefined) {
    return (
      <div className={styles.container}>
        <main className={styles.frame}>
          <div className={styles.controls}>
            <header className={styles.header}>
              <Button
                label={t('nav.back')}
                onClick={() => {
                  dispatch({ type: 'BACK' });
                }}
              />
            </header>
          </div>
          <div className={styles.middle}>
            <ScreenHeading ref={headingRef} className={styles.title} text={t('app.title')} />
          </div>
        </main>
      </div>
    );
  }

  const { lifecycle } = task;
  const send = (event: AppEvent): void => {
    dispatch(event);
  };
  const onInput = (e: InputEvent): void => {
    send({ type: 'INPUT', gameId, input: e, at: new Date().toISOString() });
  };
  const onAction = (action: FrameAction): void => {
    switch (action) {
      case 'start':
        send({ type: 'START', gameId });
        return;
      case 'resume':
        send({ type: 'RESUME', gameId });
        return;
      case 'repeat':
        if (lifecycle === 'completed') send({ type: 'REPEAT', gameId, taskId: task.taskId, fresh: fresh() });
        else send({ type: 'REPEAT_REQUEST', gameId, token: newTaskId() });
        return;
      case 'nextLevel':
        send({ type: 'NEXT_LEVEL', gameId, taskId: task.taskId, fresh: fresh() });
        return;
      case 'reset':
        send({ type: 'RESET_REQUEST', gameId, token: newTaskId() });
        return;
      case 'toStation':
        send({ type: 'TO_STATION' });
        return;
    }
  };

  const titleRow = (
    <div className={styles.titleRow}>
      <ScreenHeading
        ref={headingRef}
        className={styles.title}
        text={t(module.nameKey.key, module.nameKey.params)}
      />
      <span className={styles.level}>{t('frame.level', { level: task.level })}</span>
      <span className={styles.progress}>
        {t('frame.progress', { done: task.progress.done, total: task.progress.total })}
      </span>
    </div>
  );
  const reminder = state.reminderOpen ? (
    <Reminder
      onClose={() => {
        send({ type: 'REMINDER_CLOSE' });
      }}
    />
  ) : null;

  if (lifecycle === 'paused') {
    return (
      <div className={styles.container}>
        <PauseScreen
          testMode={testMode}
          titleRow={titleRow}
          reminder={reminder}
          onBack={() => {
            send({ type: 'BACK' });
          }}
          onAction={onAction}
        />
      </div>
    );
  }

  const taskText = module.taskText(task);
  const field = module.renderField(task, {
    disabled: lifecycle !== 'active' || state.reminderOpen,
    // The platform reduced-motion source arrives with the settings tasks; until then only the in-app override counts.
    reducedMotion: state.app.reducedMotionOverride ?? false,
    onInput,
  });

  return (
    <div className={styles.container}>
      <main className={styles.frame}>
        <div className={styles.controls}>
          {testMode ? (
            <p role="status" className={styles.marker}>
              {t('testMode.marker')}
            </p>
          ) : null}
          <header className={styles.header}>
            <Button
              label={t('nav.back')}
              onClick={() => {
                send({ type: 'BACK' });
              }}
            />
            {lifecycle === 'active' ? (
              <Button
                label={t('frame.pause')}
                onClick={() => {
                  send({ type: 'PAUSE', gameId, reason: 'player' });
                }}
              />
            ) : null}
          </header>
          <FrameControls lifecycle={lifecycle} onAction={onAction} />
        </div>
        <div className={styles.middle}>
          {titleRow}
          {taskText === null ? null : <p className={styles.text}>{t(taskText.key, taskText.params)}</p>}
          {lifecycle === 'completed' ? <p className={styles.text}>{t('frame.completed')}</p> : null}
          {lifecycle === 'interrupted' ? <p className={styles.text}>{t('frame.interrupted')}</p> : null}
          {reminder}
          <div ref={fieldSlotRef} className={styles.fieldSlot}>
            {field}
          </div>
        </div>
      </main>
    </div>
  );
}

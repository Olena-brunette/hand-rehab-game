// The common game frame (AC-4, AC-6; contracts/game-module.md "Frame layout", "Pinned frame metrics", input-source.md).
// Stacked (< 620 px container): fixed header «Назад» · progress · pause, scrolling middle (title row, task text, field slot),
// fixed footer (FrameControls). Wide (>= 620 px): a 240 px control column (marker in sim, «Назад» · pause, state controls,
// reset group, «До станції») and the field column, whose sticky title row ends with the progress.
// Start line (AC-4): while the task waits for «Почати» or «Продовжити», the frame, not the module, says which one to press. It is
// plain text after the task text, outside the status region.
// Test mode: the stacked frame shows the marker as the shell row above the frame; the wide frame shows it in the control column.
// Status messages (WCAG 2.2 AA 4.1.3): progress and the completed / interrupted texts share one `role="status"` region in the
// title row. Every lifecycle state, the pause screen included, renders the same `<main>`, so the region is never remounted.
// The frame subscribes to the InputSource and dispatches every event as one `INPUT`; the field's own buttons feed the same path.
import { useEffect, useRef, type ReactElement } from 'react';

import { useApp } from '../../app/AppProvider';
import type { AppEvent } from '../../domain/app-state';
import type { GameModule, InputEvent } from '../../domain/game-module';
import type { GameId, MessageRef } from '../../domain/ids';
import type { ActiveTask, CancelVia } from '../../domain/lifecycle';
import { t } from '../../i18n/t';
import { roomById } from '../../games/registry';
import { newTaskId } from '../../platform/ids';
import { newSeed } from '../../platform/seed';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ScreenHeading } from '../components/ScreenHeading';
import { TestModeMarker } from '../components/TestModeMarker';
import { restoreFocus, restoreFocusIfLost, useScreenFocus } from '../focus';
import { FrameControls, type FrameAction } from './FrameControls';
import styles from './GameFrame.module.css';
import { PauseControls, PauseHeading } from './PauseScreen';
import { ReminderCard } from './ReminderCard';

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

export function GameFrame() {
  const { state, dispatch, frameModules, input, testMode, reducedMotion } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fieldSlotRef = useRef<HTMLDivElement>(null);
  /** On the pause screen: the footer wrapper, so «Продовжити» is the first restore candidate. */
  const pauseControlsRef = useRef<HTMLDivElement>(null);
  /** The control that opened the current confirm dialog; focus returns to it on close (AC-17). */
  const dialogOpenerRef = useRef<HTMLElement | null>(null);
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
      restoreFocus({
        opener: null,
        fieldSlot: pauseControlsRef.current ?? fieldSlotRef.current,
        heading: headingRef.current,
      });
  }, [state.reminderOpen]);

  // Focus restore when a confirm dialog closes: opener → first field control → heading (contracts/game-module.md "Focus restore").
  const dialogWasOpen = useRef(state.dialog !== null);
  useEffect(() => {
    const was = dialogWasOpen.current;
    dialogWasOpen.current = state.dialog !== null;
    if (was && state.dialog === null) {
      const opener = dialogOpenerRef.current;
      dialogOpenerRef.current = null;
      restoreFocus({
        opener,
        fieldSlot: pauseControlsRef.current ?? fieldSlotRef.current,
        heading: headingRef.current,
      });
    }
  }, [state.dialog]);

  const task = gameId === null ? null : (state.games[gameId]?.activeTask ?? null);

  // Focus restore when the lifecycle changes and takes the focused control with it (e.g. completion removes the field control
  // and the pause button): first field control → heading (contracts/game-module.md "Focus restore").
  const lifecycleNow = task?.lifecycle ?? null;
  const lifecycleWas = useRef(lifecycleNow);
  useEffect(() => {
    const was = lifecycleWas.current;
    lifecycleWas.current = lifecycleNow;
    if (was !== null && was !== lifecycleNow)
      restoreFocusIfLost({
        opener: null,
        fieldSlot: pauseControlsRef.current ?? fieldSlotRef.current,
        heading: headingRef.current,
      });
  }, [lifecycleNow]);

  // On completion focus is on the heading, but the praise has to be seen (AC-6, T-919), also when a notice then takes room from the
  // middle. Once the player has scrolled, nothing moves. Runs after the focus restore above.
  const middleRef = useRef<HTMLDivElement>(null);
  const praiseRef = useRef<HTMLParagraphElement>(null);
  const praiseScrollTop = useRef<number | null>(null);
  const visibleNotices = state.notices.visible;
  useEffect(() => {
    const middle = middleRef.current;
    const praise = praiseRef.current;
    if (middle === null || praise === null) {
      // «Повторити» or «Наступний рівень»: the next task opens at its title.
      if (praiseScrollTop.current !== null) headingRef.current?.scrollIntoView({ block: 'nearest' });
      praiseScrollTop.current = null;
      return;
    }
    if (praiseScrollTop.current !== null && praiseScrollTop.current !== middle.scrollTop) return;
    praise.scrollIntoView({ block: 'nearest' });
    praiseScrollTop.current = middle.scrollTop;
  }, [lifecycleNow, gameId, visibleNotices]);

  const shellMarker = testMode ? <TestModeMarker className={styles.shellMarker} /> : null;
  const module = task === null ? undefined : frameModules[task.moduleId];

  if (gameId === null || task === null || module === undefined) {
    return (
      <div className={styles.container}>
        {shellMarker}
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
  const paused = lifecycle === 'paused';
  const send = (event: AppEvent): void => {
    dispatch(event);
  };
  const onInput = (e: InputEvent): void => {
    send({ type: 'INPUT', gameId, input: e, at: new Date().toISOString() });
  };
  const onAction = (action: FrameAction, opener: HTMLElement): void => {
    switch (action) {
      case 'start':
        send({ type: 'START', gameId });
        return;
      case 'resume':
        send({ type: 'RESUME', gameId });
        return;
      case 'repeat':
        if (lifecycle === 'completed') send({ type: 'REPEAT', gameId, taskId: task.taskId, fresh: fresh() });
        else {
          dialogOpenerRef.current = opener;
          send({ type: 'REPEAT_REQUEST', gameId, token: newTaskId() });
        }
        return;
      case 'nextLevel':
        send({ type: 'NEXT_LEVEL', gameId, taskId: task.taskId, fresh: fresh() });
        return;
      case 'reset':
        dialogOpenerRef.current = opener;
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
      <div role="status" className={styles.status}>
        <span className={styles.progress}>
          {t('frame.progress', { done: task.progress.done, total: task.progress.total })}
        </span>
        {lifecycle === 'completed' ? (
          <p ref={praiseRef} className={styles.message}>
            {t('frame.completed')}
          </p>
        ) : null}
        {lifecycle === 'interrupted' ? <p className={styles.message}>{t('frame.interrupted')}</p> : null}
      </div>
    </div>
  );
  const reminder = state.reminderOpen ? (
    <ReminderCard
      // Remounts between the field and the pause screen, so the card takes focus when the pause screen opens.
      key={paused ? 'pause' : 'field'}
      onClose={() => {
        send({ type: 'REMINDER_CLOSE' });
      }}
    />
  ) : null;

  const openDialog = state.dialog?.gameId === gameId ? state.dialog : null;
  const cancelDialog = (via: CancelVia): void => {
    send({ type: 'DIALOG_CANCEL', via });
  };
  const dialog =
    openDialog === null ? null : openDialog.kind === 'reset' ? (
      <ConfirmDialog
        key={openDialog.token}
        title={t('dialog.reset.title')}
        text={t('dialog.reset.text', { game: t(roomById(gameId).nameKey) })}
        confirmLabel={t('dialog.reset.confirm')}
        cancelLabel={t('dialog.reset.cancel')}
        testMode={testMode}
        onConfirm={() => {
          send({ type: 'RESET_CONFIRMED', gameId, token: openDialog.token, fresh: fresh() });
        }}
        onCancel={cancelDialog}
      />
    ) : (
      <ConfirmDialog
        key={openDialog.token}
        title={t('dialog.repeat.title')}
        text={t('dialog.repeat.text')}
        confirmLabel={t('dialog.repeat.confirm')}
        cancelLabel={t('dialog.repeat.cancel')}
        testMode={testMode}
        onConfirm={() => {
          send({ type: 'REPEAT_CONFIRMED', gameId, token: openDialog.token });
        }}
        onCancel={cancelDialog}
      />
    );

  const taskText = paused ? null : module.taskText(task);
  const startHint =
    lifecycle === 'ready'
      ? t('frame.startHint')
      : lifecycle === 'interrupted'
        ? t('frame.continueHint')
        : null;
  const field = paused
    ? null
    : module.renderField(task, {
        disabled: lifecycle !== 'active' || state.reminderOpen,
        reducedMotion,
        onInput,
      });

  return (
    <div className={styles.container}>
      {shellMarker}
      <main className={styles.frame}>
        <div className={styles.controls}>
          {testMode ? <TestModeMarker className={styles.marker} /> : null}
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
          {paused ? (
            <PauseControls controlsRef={pauseControlsRef} onAction={onAction} />
          ) : (
            <FrameControls lifecycle={lifecycle} onAction={onAction} />
          )}
        </div>
        <div ref={middleRef} className={styles.middle}>
          {titleRow}
          {taskText === null ? null : <p className={styles.text}>{t(taskText.key, taskText.params)}</p>}
          {startHint === null ? null : <p className={styles.text}>{startHint}</p>}
          {paused ? <PauseHeading /> : null}
          {reminder}
          {paused ? null : (
            <div ref={fieldSlotRef} className={styles.fieldSlot}>
              {field}
            </div>
          )}
        </div>
      </main>
      {dialog}
    </div>
  );
}

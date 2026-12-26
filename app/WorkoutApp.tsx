"use client";
import { Dashboard, Journal, Summary } from "./Progress";
import { Tools, Training, Sync } from "./Training";
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ensurePersistentStorage,
  loadAppState,
  saveAppState,
  StoragePersistenceStatus,
} from "@/lib/repository";
import {
  AppState,
  commonCompletedWorkingWeight,
  createId,
  createTemplateExercise,
  createWorkoutExercise,
  displayExerciseName,
  EMPTY_STATE,
  elapsedWorkoutMs,
  exportCsv,
  exportJson,
  formatDuration,
  normalizeExerciseName,
  parseAppStateBackup,
  previousCompletedExercise,
  progressionRecommendation,
  startCustomWorkout,
  startTemplateWorkout,
  WorkoutExercise,
  WorkoutSession,
  WorkoutTemplate,
  workoutToTemplate,
} from "@/lib/workout";
import {
  ChartMetric,
  ScreenWakeLockStatus,
  countCompletedSets,
} from "./shared";
import { HomeView } from "./HomeView";
import { TemplatesView } from "./TemplatesView";
import { ActiveWorkoutView } from "./ActiveWorkoutView";
import { HistoryView } from "./HistoryView";
import { SettingsView } from "./SettingsView";

type Tab = "home" | "templates" | "history" | "settings";
interface ScreenWakeLockSentinel {
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
  removeEventListener(type: "release", listener: () => void): void;
}

const tabItems: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "●" },
  { id: "templates", label: "Templates", icon: "▤" },
  { id: "history", label: "History", icon: "↗" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

function cloneEmptyState(): AppState {
  return structuredClone(EMPTY_STATE);
}

export default function WorkoutApp() {
  const [state, setState] = useState<AppState>(cloneEmptyState);
  const [loaded, setLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [now, setNow] = useState(() => Date.now());
  const [storageError, setStorageError] = useState("");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState("");
  const [completedWorkoutId, setCompletedWorkoutId] = useState<string | null>(
    null,
  );
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const [historyExerciseId, setHistoryExerciseId] = useState("");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("e1rm");
  const [storagePersistence, setStoragePersistence] =
    useState<StoragePersistenceStatus | null>(null);
  const [backupMessage, setBackupMessage] = useState("");
  const [screenWakeLockStatus, setScreenWakeLockStatus] =
    useState<ScreenWakeLockStatus>("requesting");
  const [beforeFinish, remember] = useState<AppState | null>(null);
  const [journal, setJournal] = useState(false);
  const initial = useRef<AppState | null>(null);
  const [retry, attempt] = useState(0);
  const [restoring, setRestoring] = useState(false);
  const restAudioContext = useRef<AudioContext | null>(null);
  const notifiedRestDeadline = useRef<number | null>(null);
  const screenWakeLock = useRef<ScreenWakeLockSentinel | null>(null);

  const activeWorkout = useMemo(
    () => state.workouts.find((workout) => workout.status === "active") ?? null,
    [state.workouts],
  );
  const completedWorkout = useMemo(
    () =>
      completedWorkoutId
        ? (state.workouts.find(
            (workout) => workout.id === completedWorkoutId,
          ) ?? null)
        : null,
    [completedWorkoutId, state.workouts],
  );

  useEffect(() => {
    let cancelled = false;
    loadAppState()
      .then((stored) => {
        if (!cancelled) {
          initial.current = stored;
          setState(stored);
          setHistoryExerciseId(stored.exercises[0]?.id ?? "");
          setLoaded(true);
          void ensurePersistentStorage().then(setStoragePersistence);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStorageError(
            "Unable to open workout storage. Your data has not been overwritten.",
          );
          setStoragePersistence("best-effort");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded || state === initial.current) return;
    initial.current = null;
    let stale = false;
    saveAppState(state).then(
      () => {
        if (!stale) setStorageError("");
      },
      () => {
        if (!stale) setStorageError("Unable to save. Keep this screen open.");
      },
    );
    return () => {
      stale = true;
    };
  }, [loaded, state, retry]);

  useEffect(() => {
    const interval = window.setInterval(
      () => setNow(Date.now()),
      activeWorkout?.id ? 1000 : 60000,
    );
    return () => window.clearInterval(interval);
  }, [activeWorkout?.id]);

  useEffect(() => {
    if (!loaded) return;

    let cancelled = false;
    const wakeLockNavigator = navigator as Navigator & {
      wakeLock?: {
        request(type: "screen"): Promise<ScreenWakeLockSentinel>;
      };
    };

    const releaseCurrentLock = () => {
      const sentinel = screenWakeLock.current;
      screenWakeLock.current = null;
      if (sentinel) void sentinel.release().catch(() => undefined);
    };

    if (!state.preferences.preventScreenLock) {
      releaseCurrentLock();
      return;
    }

    if (!wakeLockNavigator.wakeLock) {
      queueMicrotask(() => {
        if (!cancelled) setScreenWakeLockStatus("unsupported");
      });
      return () => {
        cancelled = true;
      };
    }

    const requestLock = async () => {
      if (document.visibilityState !== "visible" || screenWakeLock.current) {
        return;
      }
      setScreenWakeLockStatus("requesting");
      try {
        const sentinel = await wakeLockNavigator.wakeLock?.request("screen");
        if (!sentinel) throw new Error("Screen wake lock unavailable");
        if (cancelled) {
          void sentinel.release().catch(() => undefined);
          return;
        }
        screenWakeLock.current = sentinel;
        const handleRelease = () => {
          sentinel.removeEventListener("release", handleRelease);
          if (screenWakeLock.current === sentinel) {
            screenWakeLock.current = null;
            if (!cancelled) setScreenWakeLockStatus("unavailable");
          }
        };
        sentinel.addEventListener("release", handleRelease);
        setScreenWakeLockStatus("active");
      } catch {
        if (!cancelled) setScreenWakeLockStatus("unavailable");
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void requestLock();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    void requestLock();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      releaseCurrentLock();
    };
  }, [loaded, state.preferences.preventScreenLock]);

  useEffect(() => {
    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      const appBase = new URL(".", window.location.href);
      const register = () =>
        navigator.serviceWorker
          .register(new URL("sw.js", appBase).pathname, {
            scope: appBase.pathname,
          })
          .catch(() => undefined);
      if (document.readyState === "complete") {
        register();
        return;
      }
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  const prepareRestAudio = useCallback((): AudioContext | null => {
    try {
      const AudioContextClass =
        window.AudioContext ||
        (
          window as typeof window & {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;
      if (!AudioContextClass) return null;
      if (
        !restAudioContext.current ||
        restAudioContext.current.state === "closed"
      ) {
        restAudioContext.current = new AudioContextClass();
      }
      if (restAudioContext.current.state === "suspended") {
        void restAudioContext.current.resume();
      }
      return restAudioContext.current;
    } catch {
      return null;
    }
  }, []);

  const playRestNotification = useCallback(() => {
    const audio = prepareRestAudio();
    if (!audio) return;

    const play = () => {
      if (audio.state !== "running") return;
      [0, 0.22].forEach((delay, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const start = audio.currentTime + delay;
        oscillator.frequency.value = index === 0 ? 660 : 880;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.2);
      });
    };

    if (audio.state === "suspended") {
      void audio
        .resume()
        .then(play)
        .catch(() => undefined);
    } else {
      play();
    }
  }, [prepareRestAudio]);

  useEffect(() => {
    const deadline = activeWorkout?.restDeadline ?? null;
    if (!deadline) {
      notifiedRestDeadline.current = null;
      return;
    }
    if (deadline > now || notifiedRestDeadline.current === deadline) return;

    notifiedRestDeadline.current = deadline;
    if (state.preferences.haptics !== false)
      navigator.vibrate?.([100, 60, 100]);
    if (state.preferences.restTimerSoundEnabled) playRestNotification();
  }, [
    activeWorkout?.restDeadline,
    now,
    playRestNotification,
    state.preferences.haptics,
    state.preferences.restTimerSoundEnabled,
  ]);

  const updateActiveWorkout = useCallback(
    (updater: (workout: WorkoutSession) => WorkoutSession) => {
      setState((current) => {
        const active = current.workouts.find(
          (workout) => workout.status === "active",
        );
        if (!active) return current;
        const updated = updater(active);
        return {
          ...current,
          workouts: current.workouts.map((workout) =>
            workout.id === updated.id ? updated : workout,
          ),
        };
      });
    },
    [],
  );

  function startCustom() {
    if (activeWorkout) return;
    setNow(Date.now());
    setCompletedWorkoutId(null);
    setState((current) => ({
      ...current,
      workouts: [...current.workouts, startCustomWorkout()],
    }));
    setOverviewOpen(false);
  }

  function startTemplate(template: WorkoutTemplate) {
    if (activeWorkout) return;
    setNow(Date.now());
    setCompletedWorkoutId(null);
    setState((current) => {
      const storedTemplate =
        current.templates.find((item) => item.id === template.id) ?? template;
      return {
        ...current,
        workouts: [
          ...current.workouts,
          startTemplateWorkout(storedTemplate, current),
        ],
      };
    });
    setOverviewOpen(false);
  }

  function findOrCreateExercise(name: string) {
    const displayName = displayExerciseName(name);
    const normalizedName = normalizeExerciseName(displayName);
    if (!normalizedName) return null;
    const existing = state.exercises.find(
      (exercise) => exercise.normalizedName === normalizedName,
    );
    if (existing) return existing;
    return {
      id: createId("exercise"),
      name: displayName,
      normalizedName,
      createdAt: Date.now(),
    };
  }

  function addExerciseToWorkout(event: FormEvent) {
    event.preventDefault();
    const exercise = findOrCreateExercise(newExerciseName);
    if (!exercise) return;
    setState((current) => {
      const known =
        current.exercises.find((item) => item.id === exercise.id) ?? exercise;
      const workouts = current.workouts.map((workout) => {
        if (workout.status !== "active") return workout;
        const updated = {
          ...workout,
          currentExerciseIndex: workout.exercises.length,
          exercises: [
            ...workout.exercises,
            createWorkoutExercise(
              known,
              current.preferences.defaultRestSeconds,
            ),
          ],
        };
        return updated;
      });
      return {
        ...current,
        exercises: current.exercises.some((item) => item.id === known.id)
          ? current.exercises
          : [...current.exercises, known],
        workouts,
      };
    });
    setNewExerciseName("");
    setAddExerciseOpen(false);
    setOverviewOpen(false);
    if (!historyExerciseId) setHistoryExerciseId(exercise.id);
  }

  function updateCurrentExercise(
    updater: (exercise: WorkoutExercise) => WorkoutExercise,
  ) {
    updateActiveWorkout((workout) => ({
      ...workout,
      exercises: workout.exercises.map((exercise, index) =>
        index === workout.currentExerciseIndex ? updater(exercise) : exercise,
      ),
    }));
  }

  function updateSet(
    setId: string,
    field: "actualReps" | "actualWeight" | "actualRir",
    value: number | null,
  ) {
    updateCurrentExercise((exercise) => ({
      ...exercise,
      completed: false,
      progression: null,
      completedAt: null,
      sets: exercise.sets.map((set) =>
        set.id === setId
          ? {
              ...set,
              [field]: value,
            }
          : set,
      ),
    }));
  }

  function toggleSet(setId: string) {
    if (state.preferences.restTimerSoundEnabled) prepareRestAudio();
    if (
      state.preferences.haptics !== false &&
      !activeWorkout?.exercises[activeWorkout.currentExerciseIndex]?.sets.find(
        (s) => s.id === setId,
      )?.completed
    )
      navigator.vibrate?.(35);
    const completedAt = Date.now();
    updateActiveWorkout((workout) => {
      const exercise = workout.exercises[workout.currentExerciseIndex];
      if (!exercise) return workout;
      const targetSet = exercise.sets.find((set) => set.id === setId);
      const willComplete = !targetSet?.completed;
      const other = workout.exercises.findIndex(
        (x) =>
          x.id === exercise.partner &&
          x.partner === exercise.id &&
          x.sets.some((s) => !s.completed),
      );
      const alternate = willComplete && other >= 0;
      const skip =
        alternate &&
        exercise.sets.filter((s) => s.completed).length >=
          workout.exercises[other].sets.filter((s) => s.completed).length;
      return {
        ...workout,
        currentExerciseIndex: alternate ? other : workout.currentExerciseIndex,
        restDeadline: skip
          ? null
          : willComplete
            ? completedAt + exercise.restSeconds * 1000
            : workout.restDeadline,
        exercises: workout.exercises.map((item, index) =>
          index === workout.currentExerciseIndex
            ? {
                ...item,
                progression: null,
                sets: item.sets.map((set) =>
                  set.id === setId
                    ? {
                        ...set,
                        completed: !set.completed,
                        completedAt: !set.completed ? completedAt : null,
                      }
                    : set,
                ),
                completed: item.sets.every((set) =>
                  set.id === setId ? !set.completed : set.completed,
                ),
                completedAt: item.sets.every((set) =>
                  set.id === setId ? !set.completed : set.completed,
                )
                  ? completedAt
                  : null,
              }
            : item,
        ),
      };
    });
  }

  function toggleRestTimerSound() {
    if (!state.preferences.restTimerSoundEnabled) prepareRestAudio();
    setState((current) => ({
      ...current,
      preferences: {
        ...current.preferences,
        restTimerSoundEnabled: !current.preferences.restTimerSoundEnabled,
      },
    }));
  }

  function finishWorkout() {
    if (!activeWorkout) return;
    if (countCompletedSets(activeWorkout) === 0) {
      window.alert("Complete at least one set before finishing.");
      return;
    }
    remember(state);
    const endedAt = Date.now();
    setState((current) => {
      const storedActive = current.workouts.find(
        (workout) => workout.id === activeWorkout.id,
      );
      if (!storedActive) return current;
      const exercises = storedActive.exercises.map((exercise) => ({
        ...exercise,
        completed: exercise.sets.some((set) => set.completed),
        completedAt: exercise.sets.some((set) => set.completed)
          ? endedAt
          : null,
        progression: progressionRecommendation(
          exercise,
          previousCompletedExercise(current, exercise.exerciseId, endedAt),
          current.exercises.find((e) => e.id === exercise.exerciseId),
        ),
      }));
      const completed: WorkoutSession = {
        ...storedActive,
        status: "completed",
        endedAt,
        pausedTotalMs:
          storedActive.pausedTotalMs +
          (storedActive.pausedAt ? endedAt - storedActive.pausedAt : 0),
        pausedAt: null,
        restDeadline: null,
        exercises,
      };
      return {
        ...current,
        templates: current.templates.map((template) =>
          storedActive.deload || template.id !== completed.sourceTemplateId
            ? template
            : {
                ...template,
                updatedAt: endedAt,
                exercises: template.exercises.map((templateExercise, index) => {
                  const indexedResult = exercises[index];
                  const result =
                    indexedResult?.exerciseId === templateExercise.exerciseId
                      ? indexedResult
                      : exercises.find(
                          (exercise) =>
                            exercise.exerciseId === templateExercise.exerciseId,
                        );
                  const actualWeight = result
                    ? commonCompletedWorkingWeight(result)
                    : undefined;
                  return actualWeight !== undefined
                    ? {
                        ...templateExercise,
                        targetWeight: actualWeight,
                      }
                    : templateExercise;
                }),
              },
        ),
        workouts: current.workouts.map((workout) =>
          workout.id === completed.id ? completed : workout,
        ),
      };
    });
    setCompletedWorkoutId(activeWorkout.id);
    setOverviewOpen(false);
  }

  function discardWorkout() {
    if (!activeWorkout) return;
    if (
      !window.confirm(
        "Discard this workout? Its completed sets will not appear in history.",
      )
    ) {
      return;
    }
    setState((current) => ({
      ...current,
      workouts: current.workouts.map((workout) =>
        workout.id === activeWorkout.id
          ? {
              ...workout,
              status: "discarded",
              endedAt: Date.now(),
              restDeadline: null,
            }
          : workout,
      ),
    }));
    setOverviewOpen(false);
    setActiveTab("home");
  }

  function saveCompletedAsTemplate() {
    if (!completedWorkout || completedWorkout.sourceTemplateId) return;
    const template = workoutToTemplate(completedWorkout);
    setState((current) => ({
      ...current,
      templates: [...current.templates, template],
    }));
    setCompletedWorkoutId(null);
    setActiveTab("templates");
  }

  function createTemplate() {
    const nowValue = Date.now();
    const template: WorkoutTemplate = {
      id: createId("template"),
      name: "New template",
      createdAt: nowValue,
      updatedAt: nowValue,
      exercises: [],
    };
    setState((current) => ({
      ...current,
      templates: [...current.templates, template],
    }));
    setEditingTemplateId(template.id);
  }

  function updateTemplate(
    templateId: string,
    updater: (template: WorkoutTemplate) => WorkoutTemplate,
  ) {
    setState((current) => ({
      ...current,
      templates: current.templates.map((template) =>
        template.id === templateId
          ? { ...updater(template), updatedAt: Date.now() }
          : template,
      ),
    }));
  }

  function addExerciseToTemplate(
    event: FormEvent,
    templateId: string,
    name: string,
    onDone: () => void,
  ) {
    event.preventDefault();
    const exercise = findOrCreateExercise(name);
    if (!exercise) return;
    setState((current) => ({
      ...current,
      exercises: current.exercises.some((item) => item.id === exercise.id)
        ? current.exercises
        : [...current.exercises, exercise],
      templates: current.templates.map((template) =>
        template.id === templateId
          ? {
              ...template,
              updatedAt: Date.now(),
              exercises: [
                ...template.exercises,
                createTemplateExercise(
                  exercise,
                  current.preferences.defaultRestSeconds,
                ),
              ],
            }
          : template,
      ),
    }));
    onDone();
    if (!historyExerciseId) setHistoryExerciseId(exercise.id);
  }

  function deleteTemplate(templateId: string) {
    if (!window.confirm("Delete this template? Workout history is unaffected."))
      return;
    setState((current) => ({
      ...current,
      templates: current.templates.filter(
        (template) => template.id !== templateId,
      ),
    }));
    setEditingTemplateId(null);
  }

  function deleteWorkout(workoutId: string) {
    const workout = state.workouts.find((item) => item.id === workoutId);
    if (!workout || workout.status === "active") return;
    if (
      !window.confirm(
        `Delete “${workout.name}”? This removes the complete workout from every exercise history.`,
      )
    ) {
      return;
    }
    setState((current) => ({
      ...current,
      workouts: current.workouts.filter((item) => item.id !== workoutId),
    }));
    if (completedWorkoutId === workoutId) setCompletedWorkoutId(null);
  }

  function downloadFile(filename: string, type: string, contents: string) {
    const file = new File([contents], filename, { type });
    const shareNavigator = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (
      navigator.share &&
      shareNavigator.canShare?.({ files: [file] }) &&
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      navigator
        .share({ files: [file], title: filename })
        .then(() => markBackup(type))
        .catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    markBackup(type);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function markBackup(type: string) {
    if (type === "application/json")
      setState((s) => ({
        ...s,
        preferences: { ...s.preferences, backupAt: Date.now() },
      }));
  }
  async function importJsonBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setBackupMessage("");
    let imported: AppState;
    try {
      imported = parseAppStateBackup(await file.text());
    } catch (error) {
      setStorageError(
        error instanceof Error
          ? error.message
          : "We could not read that backup.",
      );
      return;
    }

    await restore(imported);
  }

  async function restore(imported: AppState) {
    if (
      !window.confirm(
        "Backup contains " +
          imported.workouts.length +
          " sessions, " +
          imported.templates.length +
          " templates and " +
          imported.exercises.length +
          " exercises. Replace all local data and settings?",
      )
    ) {
      return;
    }

    try {
      setRestoring(true);
      await saveAppState(imported);
      initial.current = imported;
      setState(imported);
      setHistoryExerciseId(imported.exercises[0]?.id ?? "");
      setCompletedWorkoutId(null);
      setEditingTemplateId(null);
      setStorageError("");
      setBackupMessage("Backup restored successfully.");
    } catch {
      setStorageError(
        "We could not restore that backup. Your current data is unchanged.",
      );
    } finally {
      setRestoring(false);
    }
  }

  if (!loaded && storageError)
    return (
      <main className="coach" role="alert">
        {storageError}
        <button onClick={() => location.reload()}>Retry storage</button>
      </main>
    );
  if (!loaded || restoring) {
    return (
      <main className="loading-screen" aria-live="polite">
        <div className="brand-mark" aria-hidden="true">
          W
        </div>
        <p>Loading your workouts…</p>
      </main>
    );
  }

  if (activeWorkout) {
    return (
      <ActiveWorkoutView
        workout={activeWorkout}
        state={state}
        now={now}
        tools={
          <Tools
            key={
              activeWorkout.exercises[activeWorkout.currentExerciseIndex]?.id
            }
            state={state}
            change={setState}
            w={activeWorkout}
          />
        }
        storageError={
          storageError && (
            <>
              {storageError}{" "}
              <button onClick={() => attempt((x) => x + 1)}>Retry</button>
            </>
          )
        }
        overviewOpen={overviewOpen}
        addExerciseOpen={addExerciseOpen}
        newExerciseName={newExerciseName}
        onExerciseNameChange={setNewExerciseName}
        onOpenOverview={() => setOverviewOpen(true)}
        onCloseOverview={() => setOverviewOpen(false)}
        onOpenAddExercise={() => setAddExerciseOpen(true)}
        onCloseAddExercise={() => setAddExerciseOpen(false)}
        onAddExercise={addExerciseToWorkout}
        onSelectExercise={(index) => {
          updateActiveWorkout((workout) => ({
            ...workout,
            currentExerciseIndex: index,
          }));
          setOverviewOpen(false);
        }}
        onRenameWorkout={(name) =>
          updateActiveWorkout((workout) => ({ ...workout, name }))
        }
        onPause={() =>
          updateActiveWorkout((workout) =>
            workout.pausedAt
              ? {
                  ...workout,
                  pausedTotalMs:
                    workout.pausedTotalMs + (Date.now() - workout.pausedAt),
                  pausedAt: null,
                }
              : { ...workout, pausedAt: Date.now() },
          )
        }
        onUpdateExercise={updateCurrentExercise}
        onUpdateSet={updateSet}
        onToggleSet={toggleSet}
        onRestChange={(deadline) =>
          updateActiveWorkout((workout) => ({
            ...workout,
            restDeadline: deadline,
          }))
        }
        restTimerSoundEnabled={state.preferences.restTimerSoundEnabled}
        onToggleRestTimerSound={toggleRestTimerSound}
        onMoveExercise={(from, direction) =>
          updateActiveWorkout((workout) => {
            const to = from + direction;
            if (to < 0 || to >= workout.exercises.length) return workout;
            const exercises = [...workout.exercises];
            [exercises[from], exercises[to]] = [exercises[to], exercises[from]];
            return {
              ...workout,
              exercises,
              currentExerciseIndex:
                workout.currentExerciseIndex === from
                  ? to
                  : workout.currentExerciseIndex === to
                    ? from
                    : workout.currentExerciseIndex,
            };
          })
        }
        onRemoveExercise={(index) =>
          updateActiveWorkout((workout) => {
            const exercises = workout.exercises
              .filter((_, i) => i !== index)
              .map((e) =>
                e.partner === workout.exercises[index].id
                  ? { ...e, partner: undefined }
                  : e,
              );
            return {
              ...workout,
              exercises,
              currentExerciseIndex: Math.max(
                0,
                Math.min(workout.currentExerciseIndex, exercises.length - 1),
              ),
            };
          })
        }
        onFinish={finishWorkout}
        onDiscard={discardWorkout}
      />
    );
  }

  return (
    <div className="app-shell">
      {storageError && (
        <div className="error-banner" role="alert">
          {storageError}{" "}
          <button onClick={() => attempt((x) => x + 1)}>Retry</button>
        </div>
      )}
      <header className="app-header">
        <div>
          <span className="eyebrow">Workout Tracker</span>
          <h1>
            {activeTab === "home" && "Ready when you are."}
            {activeTab === "templates" && "Your routines."}
            {activeTab === "history" && "Progress, clearly."}
            {activeTab === "settings" && "Your app."}
          </h1>
        </div>
        <div className="brand-mark small" aria-hidden="true">
          W
        </div>
      </header>

      <main className="main-content">
        {activeTab === "home" && (
          <>
            <Dashboard state={state} start={startTemplate} />
            {state.workouts.length > 0 &&
              now -
                (state.preferences.backupAt ?? state.workouts[0].startedAt) >
                14 * 86400000 && (
                <button
                  className="coach"
                  onClick={() => setActiveTab("settings")}
                >
                  Time to export a JSON backup →
                </button>
              )}
            <HomeView
              state={state}
              now={now}
              onStartCustom={startCustom}
              onShowTemplates={() => setActiveTab("templates")}
              onShowHistory={() => setActiveTab("history")}
            />
          </>
        )}
        {activeTab === "templates" && (
          <TemplatesView
            state={state}
            editingId={editingTemplateId}
            onEdit={setEditingTemplateId}
            onCreate={createTemplate}
            onStart={startTemplate}
            onUpdate={updateTemplate}
            onDelete={deleteTemplate}
            onAddExercise={addExerciseToTemplate}
          />
        )}
        {activeTab === "history" && (
          <>
            <div className="coach fields">
              <button aria-pressed={!journal} onClick={() => setJournal(false)}>
                Exercises
              </button>
              <button aria-pressed={journal} onClick={() => setJournal(true)}>
                Calendar & sessions
              </button>
            </div>
            {journal ? (
              <Journal state={state} change={setState} />
            ) : (
              <HistoryView
                state={state}
                exerciseId={historyExerciseId}
                chartMetric={chartMetric}
                onExerciseChange={setHistoryExerciseId}
                onChartMetricChange={setChartMetric}
                onDeleteWorkout={deleteWorkout}
              />
            )}
          </>
        )}
        {activeTab === "settings" && (
          <>
            <Training state={state} change={setState} />
            <Sync state={state} restore={restore} />
            <SettingsView
              state={state}
              screenWakeLockStatus={
                state.preferences.preventScreenLock
                  ? screenWakeLockStatus
                  : "off"
              }
              onPreventScreenLockChange={(enabled) =>
                setState((current) => ({
                  ...current,
                  preferences: {
                    ...current.preferences,
                    preventScreenLock: enabled,
                  },
                }))
              }
              onRestChange={(seconds) =>
                setState((current) => ({
                  ...current,
                  preferences: {
                    ...current.preferences,
                    defaultRestSeconds: seconds,
                  },
                }))
              }
              onExportJson={() =>
                downloadFile(
                  `workout-tracker-${new Date().toISOString().slice(0, 10)}.json`,
                  "application/json",
                  exportJson(state),
                )
              }
              onExportCsv={() =>
                downloadFile(
                  `workout-history-${new Date().toISOString().slice(0, 10)}.csv`,
                  "text/csv",
                  exportCsv(state),
                )
              }
              onImportJson={importJsonBackup}
              storagePersistence={storagePersistence}
              backupMessage={backupMessage}
            />
          </>
        )}
      </main>

      <nav className="tab-bar" aria-label="Primary navigation">
        {tabItems.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? "active" : ""}
            onClick={() => {
              setActiveTab(tab.id);
              setCompletedWorkoutId(null);
              setEditingTemplateId(null);
            }}
            aria-current={activeTab === tab.id ? "page" : undefined}
          >
            <span className="tab-icon" aria-hidden="true">
              {tab.icon}
            </span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {completedWorkout && (
        <div className="modal-backdrop">
          <section className="completion-card" role="dialog" aria-modal="true">
            <span className="success-ring" aria-hidden="true">
              ✓
            </span>
            <span className="eyebrow">Workout complete</span>
            <h2>Strong work.</h2>
            <div className="completion-stats">
              <div>
                <strong>
                  {formatDuration(elapsedWorkoutMs(completedWorkout))}
                </strong>
                <span>Duration</span>
              </div>
              <div>
                <strong>{countCompletedSets(completedWorkout)}</strong>
                <span>Sets</span>
              </div>
              <div>
                <strong>
                  {
                    completedWorkout.exercises.filter(
                      (exercise) => exercise.completed,
                    ).length
                  }
                </strong>
                <span>Exercises</span>
              </div>
            </div>
            <Summary state={state} w={completedWorkout} />
            {beforeFinish && (
              <button
                className="text-button"
                onClick={() => {
                  setState(beforeFinish);
                  remember(null);
                  setCompletedWorkoutId(null);
                }}
              >
                Undo finish
              </button>
            )}
            <div className="completion-progressions">
              {completedWorkout.exercises
                .filter((exercise) => exercise.progression)
                .map((exercise) => (
                  <div key={exercise.id}>
                    <span>{exercise.name}</span>
                    <strong>{exercise.progression?.title}</strong>
                  </div>
                ))}
            </div>
            {!completedWorkout.sourceTemplateId && (
              <button
                className="primary-button"
                onClick={saveCompletedAsTemplate}
              >
                Save as template
              </button>
            )}
            <button
              className="text-button"
              onClick={() => setCompletedWorkoutId(null)}
            >
              Done
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

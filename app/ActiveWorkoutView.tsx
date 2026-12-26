import { FormEvent } from "react";
import {
  AppState,
  createWorkoutSet,
  elapsedWorkoutMs,
  formatDuration,
  formatLoggedRirLabel,
  formatRirLabel,
  formatRirSetInstruction,
  formatWeight,
  RIR_OPTIONS,
  previousCompletedExercise,
  progressionRecommendation,
  recentExerciseHistory,
  SUGGESTED_EXERCISES,
  updateUnfinishedSetWeights,
  WorkoutExercise,
  WorkoutSession,
} from "@/lib/workout";
import {
  REST_OPTIONS,
  dateLabel,
  formatRepTargets,
  NumericInput,
  ExerciseDatalist,
} from "./shared";

export function ActiveWorkoutView({
  workout,
  state,
  now,
  tools,
  storageError,
  overviewOpen,
  addExerciseOpen,
  newExerciseName,
  onExerciseNameChange,
  onOpenOverview,
  onCloseOverview,
  onOpenAddExercise,
  onCloseAddExercise,
  onAddExercise,
  onSelectExercise,
  onRenameWorkout,
  onPause,
  onUpdateExercise,
  onUpdateSet,
  onToggleSet,
  onRestChange,
  restTimerSoundEnabled,
  onToggleRestTimerSound,
  onMoveExercise,
  onRemoveExercise,
  onFinish,
  onDiscard,
}: {
  workout: WorkoutSession;
  state: AppState;
  now: number;
  tools: React.ReactNode;
  storageError: React.ReactNode;
  overviewOpen: boolean;
  addExerciseOpen: boolean;
  newExerciseName: string;
  onExerciseNameChange: (value: string) => void;
  onOpenOverview: () => void;
  onCloseOverview: () => void;
  onOpenAddExercise: () => void;
  onCloseAddExercise: () => void;
  onAddExercise: (event: FormEvent) => void;
  onSelectExercise: (index: number) => void;
  onRenameWorkout: (name: string) => void;
  onPause: () => void;
  onUpdateExercise: (
    updater: (exercise: WorkoutExercise) => WorkoutExercise,
  ) => void;
  onUpdateSet: (
    setId: string,
    field: "actualReps" | "actualWeight" | "actualRir",
    value: number | null,
  ) => void;
  onToggleSet: (id: string) => void;
  onRestChange: (deadline: number | null) => void;
  restTimerSoundEnabled: boolean;
  onToggleRestTimerSound: () => void;
  onMoveExercise: (index: number, direction: -1 | 1) => void;
  onRemoveExercise: (index: number) => void;
  onFinish: () => void;
  onDiscard: () => void;
}) {
  const current = workout.exercises[workout.currentExerciseIndex];
  const history = current
    ? recentExerciseHistory(state, current.exerciseId)
    : [];
  const previousExercise = current
    ? previousCompletedExercise(state, current.exerciseId, workout.startedAt)
    : undefined;
  const recommendation = current
    ? progressionRecommendation(
        current,
        previousExercise,
        state.exercises.find((e) => e.id === current.exerciseId),
      )
    : null;
  const firstUnfinishedSet = current?.sets.find((set) => !set.completed);
  const todayWorkingWeight = firstUnfinishedSet
    ? firstUnfinishedSet.prescribedWeight
    : (current?.sets[0]?.prescribedWeight ?? null);
  const restRemaining = workout.restDeadline
    ? Math.max(0, Math.ceil((workout.restDeadline - now) / 1000))
    : 0;
  const nextExercise =
    workout.exercises[workout.currentExerciseIndex + 1] ?? null;

  return (
    <div className="workout-screen">
      {storageError && (
        <div className="error-banner" role="alert">
          {storageError}
        </div>
      )}
      <header className="workout-header">
        <button className="overview-button" onClick={onOpenOverview}>
          <span aria-hidden="true">☰</span>
          Overview
        </button>
        <div className="timer-display">
          <span>
            {restRemaining > 0
              ? "Rest " + formatDuration(restRemaining * 1000)
              : workout.pausedAt
                ? "Paused"
                : "Workout time"}
          </span>
          <strong>{formatDuration(elapsedWorkoutMs(workout, now))}</strong>
        </div>
        <button className="pause-button" onClick={onPause}>
          {workout.pausedAt ? "Resume" : "Pause"}
        </button>
      </header>

      <main className="workout-content">
        {workout.pausedAt && (
          <div className="paused-banner">
            Workout paused. Your progress is saved.
          </div>
        )}
        {!current ? (
          <section className="empty-workout">
            <span className="empty-icon" aria-hidden="true">
              +
            </span>
            <span className="eyebrow">Custom workout</span>
            <h1>Add your first exercise.</h1>
            <p>Choose a familiar movement or create one as you go.</p>
            <button
              className="primary-button compact"
              onClick={onOpenAddExercise}
            >
              Add exercise
            </button>
          </section>
        ) : (
          <>
            <section className="exercise-hero">
              <div>
                <span className="eyebrow">
                  Exercise {workout.currentExerciseIndex + 1} of{" "}
                  {workout.exercises.length}
                </span>
                <h1>{current.name}</h1>
                <p>
                  {current.sets.filter((set) => set.completed).length} of{" "}
                  {current.sets.length} sets complete
                </p>
                {current.sets[0] && (
                  <p className="prescription-summary">
                    {formatRepTargets(current.sets)} target reps · range{" "}
                    {current.sets[0].prescribedRepMin}–
                    {current.sets[0].prescribedRepMax} @ RIR{" "}
                    {formatRirLabel(current.sets[0].prescribedRir)}
                    {" · "}
                    {formatWeight(current.sets[0].prescribedWeight)}
                  </p>
                )}
              </div>
              <span
                className={`status-pill ${current.completed ? "complete" : ""}`}
              >
                {current.completed ? "Complete" : "In progress"}
              </span>
            </section>

            {tools}
            {current.sets[0] && (
              <section
                className="set-goal-card"
                aria-label="How to perform each set"
              >
                <div className="set-goal-badge">
                  <span>Stop at</span>
                  <strong>
                    RIR {formatRirLabel(current.sets[0].prescribedRir)}
                  </strong>
                </div>
                <div className="set-goal-copy">
                  <span className="eyebrow">Today&apos;s prescription</span>
                  <h2>Aim for {formatRepTargets(current.sets)} clean reps.</h2>
                  {current.prescription && (
                    <div className="prescription-reason">
                      <strong>{current.prescription.title}</strong>
                      <p>
                        {current.prescription.detail}
                        {current.prescription.sourceDate
                          ? ` Based on ${dateLabel(current.prescription.sourceDate)}.`
                          : ""}
                      </p>
                    </div>
                  )}
                  <p>
                    {formatRirSetInstruction(current.sets[0].prescribedRir)}{" "}
                    Then log the reps completed and the RIR you actually had.
                  </p>
                  <div className="working-weight-control">
                    <label>
                      <span>Today&apos;s working weight</span>
                      <div>
                        <NumericInput
                          min="0"
                          step="0.1"
                          inputMode="decimal"
                          placeholder="Bodyweight"
                          value={todayWorkingWeight}
                          onValueChange={(value) => {
                            const weight =
                              value === "" ? null : Math.max(0, Number(value));
                            onUpdateExercise((exercise) =>
                              updateUnfinishedSetWeights(exercise, weight),
                            );
                          }}
                        />
                        <strong>kg</strong>
                      </div>
                    </label>
                    <small>
                      {current.prescription?.nominalWeight
                        ? `Nominal suggestion: ${formatWeight(current.prescription.nominalWeight)}. Enter the closest weight this machine offers.`
                        : "Leave blank for bodyweight, or enter the available machine setting."}
                    </small>
                  </div>
                  <details>
                    <summary>How the rep range and RIR work together</summary>
                    <ul>
                      <li>
                        If you reach {current.sets[0].prescribedRepMax} and
                        could do more than the target, stop there and log the
                        higher RIR.
                      </li>
                      <li>
                        If the target RIR arrives between{" "}
                        {current.sets[0].prescribedRepMin} and{" "}
                        {current.sets[0].prescribedRepMax} reps, end the set
                        there.
                      </li>
                      <li>
                        If it arrives before {current.sets[0].prescribedRepMin},
                        stop anyway and log the miss; the weight was too heavy
                        today.
                      </li>
                      <li>
                        RIR 0 means technical failure. Do not deliberately train
                        to failure unless the plan says RIR 0.
                      </li>
                    </ul>
                  </details>
                </div>
              </section>
            )}

            {history.length > 0 && (
              <section className="history-hint">
                <div className="history-hint-heading">
                  <span className="eyebrow">Last two times</span>
                  <span aria-hidden="true">↗</span>
                </div>
                <div className="history-hint-grid">
                  {history.map((item) => (
                    <div key={item.workoutId}>
                      <span>{dateLabel(item.date)}</span>
                      <strong>{item.setSummary}</strong>
                      <span>
                        Best {formatWeight(item.bestWeight)} · Avg RIR{" "}
                        {item.averageRir?.toFixed(1) ?? "—"}
                      </span>
                      <small className="rir-average">
                        {item.averageRir === null
                          ? "RIR not logged"
                          : `Ø RIR ${item.averageRir.toFixed(1)}`}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {restRemaining > 0 && (
              <section className="rest-timer" aria-live="polite">
                <div className="rest-clock">
                  <span>Rest</span>
                  <strong>{formatDuration(restRemaining * 1000)}</strong>
                </div>
                <div className="rest-progress">
                  <i
                    style={{
                      width: `${Math.min(
                        100,
                        (restRemaining / current.restSeconds) * 100,
                      )}%`,
                    }}
                  />
                </div>
                <div className="rest-actions">
                  <button
                    className={restTimerSoundEnabled ? "sound-enabled" : ""}
                    aria-pressed={restTimerSoundEnabled}
                    onClick={onToggleRestTimerSound}
                  >
                    <span aria-hidden="true">
                      {restTimerSoundEnabled ? "🔔" : "🔕"}
                    </span>{" "}
                    Sound {restTimerSoundEnabled ? "on" : "off"}
                  </button>
                  <button
                    onClick={() =>
                      onRestChange((workout.restDeadline ?? now) + 30000)
                    }
                  >
                    +30s
                  </button>
                  <button onClick={() => onRestChange(null)}>Skip rest</button>
                </div>
              </section>
            )}

            <section className="sets-card">
              <div className="sets-header">
                <span>Set</span>
                <span>kg</span>
                <span>Reps</span>
                <span>RIR</span>
                <span>Done</span>
              </div>
              {current.sets.map((set, index) => (
                <div
                  className={`set-row ${set.completed ? "completed" : ""}`}
                  key={set.id}
                >
                  <span className="set-number">{index + 1}</span>
                  <label>
                    <span className="sr-only">Weight for set {index + 1}</span>
                    <NumericInput
                      min="0"
                      step="0.5"
                      inputMode="decimal"
                      placeholder="—"
                      value={set.actualWeight}
                      onValueChange={(value) => {
                        onUpdateSet(
                          set.id,
                          "actualWeight",
                          value === "" ? null : Math.max(0, Number(value)),
                        );
                      }}
                    />
                  </label>
                  <label>
                    <span className="sr-only">Reps for set {index + 1}</span>
                    <NumericInput
                      min="0"
                      inputMode="numeric"
                      value={set.actualReps}
                      onValueChange={(value) => {
                        onUpdateSet(
                          set.id,
                          "actualReps",
                          Math.max(0, Number(value)),
                        );
                      }}
                    />
                  </label>
                  <label>
                    <span className="sr-only">RIR for set {index + 1}</span>
                    <select
                      className="rir-select"
                      value={set.actualRir ?? ""}
                      onChange={(event) =>
                        onUpdateSet(
                          set.id,
                          "actualRir",
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                        )
                      }
                    >
                      <option value="">?</option>
                      {RIR_OPTIONS.map((rir) => (
                        <option value={rir} key={rir}>
                          {formatLoggedRirLabel(rir)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="set-check"
                    aria-label={`${set.completed ? "Undo" : "Complete"} set ${
                      index + 1
                    }`}
                    aria-pressed={set.completed}
                    onClick={() => onToggleSet(set.id)}
                  >
                    {set.completed ? "✓" : ""}
                  </button>
                </div>
              ))}
              <p className="rir-log-hint">
                <strong>Log actual RIR after each set:</strong> 0 = no clean
                reps left, 1 = one left, and 2+ = two or more left. Higher RIR
                is intentionally grouped because it is difficult to estimate
                precisely. It is not a test you need to take to failure.
              </p>
              <div className="sets-footer">
                <button
                  className="text-button"
                  onClick={() =>
                    onUpdateExercise((exercise) => ({
                      ...exercise,
                      sets: [
                        ...exercise.sets,
                        createWorkoutSet(
                          exercise.sets[0]?.prescribedRepMin,
                          exercise.sets[0]?.prescribedRepMax,
                          exercise.sets[0]?.prescribedRir,
                          exercise.sets[0]?.prescribedWeight,
                          exercise.sets[0]?.prescribedReps,
                        ),
                      ],
                      completed: false,
                      progression: null,
                    }))
                  }
                >
                  + Add set
                </button>
                <label className="rest-field">
                  Rest
                  <select
                    value={current.restSeconds}
                    onChange={(event) =>
                      onUpdateExercise((exercise) => ({
                        ...exercise,
                        restSeconds: Number(event.target.value),
                      }))
                    }
                  >
                    {REST_OPTIONS.map((seconds) => (
                      <option value={seconds} key={seconds}>
                        {seconds}s
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section
              className={`progression-card ${recommendation?.kind ?? ""}`}
            >
              <div>
                <span className="eyebrow">Next workout</span>
                <h2>{recommendation?.title}</h2>
                <p>{recommendation?.detail}</p>
              </div>
              <span className="progression-icon" aria-hidden="true">
                {recommendation?.kind === "increase" && "↑"}
                {recommendation?.kind === "reduce" && "↓"}
                {recommendation?.kind === "hold" && "→"}
                {recommendation?.kind === "insufficient" && "·"}
              </span>
            </section>
          </>
        )}
      </main>

      {current && (
        <footer className="workout-footer">
          <button className="secondary-button" onClick={onOpenOverview}>
            {workout.exercises.filter((exercise) => exercise.completed).length}/
            {workout.exercises.length} complete
          </button>
          {nextExercise ? (
            <button
              className="primary-button next-exercise-button"
              onClick={() => onSelectExercise(workout.currentExerciseIndex + 1)}
              aria-label={`Go to next exercise: ${nextExercise.name}`}
            >
              <span>Next</span>
              <strong>{nextExercise.name}</strong>
              <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button className="primary-button" onClick={onFinish}>
              Finish workout
            </button>
          )}
        </footer>
      )}

      {overviewOpen && (
        <div className="modal-backdrop sheet-backdrop">
          <section className="bottom-sheet" role="dialog" aria-modal="true">
            <div className="sheet-grabber" />
            <div className="sheet-heading">
              <label>
                <span className="eyebrow">
                  Workout overview{" "}
                  {restRemaining > 0 &&
                    " · Rest " + formatDuration(restRemaining * 1000)}
                </span>
                <input
                  className="workout-name-input"
                  value={workout.name}
                  onChange={(event) => onRenameWorkout(event.target.value)}
                  aria-label="Workout name"
                />
              </label>
              <button
                className="icon-button"
                onClick={onCloseOverview}
                aria-label="Close overview"
              >
                ×
              </button>
            </div>
            <div className="overview-list">
              {workout.exercises.map((exercise, index) => (
                <article
                  className={`overview-item ${
                    workout.currentExerciseIndex === index ? "current" : ""
                  }`}
                  key={exercise.id}
                >
                  <button
                    className="overview-select"
                    onClick={() => onSelectExercise(index)}
                  >
                    <span
                      className={`overview-status ${
                        exercise.completed ? "complete" : ""
                      }`}
                    >
                      {exercise.completed ? "✓" : index + 1}
                    </span>
                    <span>
                      <strong>{exercise.name}</strong>
                      <small>
                        {exercise.sets.filter((set) => set.completed).length}/
                        {exercise.sets.length} sets
                      </small>
                    </span>
                  </button>
                  <div className="reorder-actions">
                    <button
                      aria-label={`Move ${exercise.name} up`}
                      disabled={index === 0}
                      onClick={() => onMoveExercise(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      aria-label={`Move ${exercise.name} down`}
                      disabled={index === workout.exercises.length - 1}
                      onClick={() => onMoveExercise(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      className="danger-text"
                      aria-label={`Remove ${exercise.name}`}
                      onClick={() => onRemoveExercise(index)}
                    >
                      ×
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <button
              className="secondary-button full"
              onClick={onOpenAddExercise}
            >
              + Add exercise
            </button>
            <div className="sheet-footer">
              <button className="danger-button" onClick={onDiscard}>
                Discard
              </button>
              <button className="primary-button" onClick={onFinish}>
                Finish workout
              </button>
            </div>
          </section>
        </div>
      )}

      {addExerciseOpen && (
        <div className="modal-backdrop">
          <section className="add-modal" role="dialog" aria-modal="true">
            <div className="sheet-heading">
              <div>
                <span className="eyebrow">Exercise catalog</span>
                <h2>Add an exercise</h2>
              </div>
              <button
                className="icon-button"
                onClick={onCloseAddExercise}
                aria-label="Close exercise picker"
              >
                ×
              </button>
            </div>
            <form onSubmit={onAddExercise}>
              <label className="field-label">
                Exercise name
                <input
                  autoFocus
                  list="exercise-catalog"
                  value={newExerciseName}
                  onChange={(event) => onExerciseNameChange(event.target.value)}
                  placeholder="e.g. Bench Press"
                />
              </label>
              <button className="primary-button full" type="submit">
                Add to workout
              </button>
            </form>
            <div className="suggestion-chips">
              {SUGGESTED_EXERCISES.slice(0, 6).map((name) => (
                <button key={name} onClick={() => onExerciseNameChange(name)}>
                  {name}
                </button>
              ))}
            </div>
          </section>
          <ExerciseDatalist state={state} />
        </div>
      )}
    </div>
  );
}

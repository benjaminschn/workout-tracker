import {
  AppState,
  exerciseHistory,
  ExerciseHistoryPoint,
  formatWeight,
} from "@/lib/workout";
import { ChartMetric, dateLabel, longDateLabel } from "./shared";

export function HistoryView({
  state,
  exerciseId,
  chartMetric,
  onExerciseChange,
  onChartMetricChange,
  onDeleteWorkout,
}: {
  state: AppState;
  exerciseId: string;
  chartMetric: ChartMetric;
  onExerciseChange: (id: string) => void;
  onChartMetricChange: (metric: ChartMetric) => void;
  onDeleteWorkout: (workoutId: string) => void;
}) {
  const history = exerciseId ? exerciseHistory(state, exerciseId) : [];
  const exercise = state.exercises.find((item) => item.id === exerciseId);
  const visible = history.slice(-8);
  const repsOnly =
    chartMetric !== "rir" && visible.every((p) => !p.estimatedOneRepMax);
  const metric = (p: ExerciseHistoryPoint) =>
    chartMetric === "rir"
      ? (p.averageRir ?? 0)
      : repsOnly
        ? p.totalReps
        : chartMetric === "weight"
          ? p.bestWeight
          : chartMetric === "e1rm"
            ? p.estimatedOneRepMax
            : p.volume;
  const maximum = Math.max(1, ...visible.map(metric));
  if (!state.exercises.length) {
    return (
      <section className="empty-state">
        <div className="empty-icon" aria-hidden="true">
          ↗
        </div>
        <h2>No exercise history yet</h2>
        <p>Complete a workout to unlock progress charts and session details.</p>
      </section>
    );
  }

  return (
    <div className="page-stack">
      <section className="history-controls">
        <label className="field-label">
          Exercise
          <select
            value={exerciseId}
            onChange={(event) => onExerciseChange(event.target.value)}
          >
            {state.exercises.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented-control" aria-label="Chart metric">
          <button
            className={chartMetric === "e1rm" ? "active" : ""}
            onClick={() => onChartMetricChange("e1rm")}
          >
            Est. strength
          </button>
          <button
            className={chartMetric === "volume" ? "active" : ""}
            onClick={() => onChartMetricChange("volume")}
          >
            Volume
          </button>
          <button
            className={chartMetric === "weight" ? "active" : ""}
            onClick={() => onChartMetricChange("weight")}
          >
            Best load
          </button>
          <button
            className={chartMetric === "rir" ? "active" : ""}
            onClick={() => onChartMetricChange("rir")}
          >
            Avg RIR
          </button>
        </div>
      </section>

      {history.length ? (
        <>
          <section className="chart-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  {chartMetric === "rir"
                    ? "Average RIR (2+ counts as 2)"
                    : repsOnly
                      ? "Total reps"
                      : chartMetric === "weight"
                        ? "Best load"
                        : chartMetric === "e1rm"
                          ? "Estimated one-rep max"
                          : "Total volume"}
                </span>
                <h2>{exercise?.name}</h2>
              </div>
              <div className="chart-latest">
                <strong>
                  {chartMetric === "rir"
                    ? (visible.at(-1)?.averageRir?.toFixed(1) ?? "—")
                    : chartMetric === "weight" && !repsOnly
                      ? formatWeight(visible.at(-1)?.bestWeight ?? 0)
                      : repsOnly
                        ? visible.at(-1)?.totalReps + " reps"
                        : chartMetric === "e1rm"
                          ? formatWeight(
                              history.at(-1)?.estimatedOneRepMax ?? 0,
                            )
                          : `${Math.round(history.at(-1)?.volume ?? 0)} kg`}
                </strong>
                <span>latest</span>
              </div>
            </div>
            <div className="bar-chart" aria-label={`${exercise?.name} chart`}>
              {visible.map((item) => {
                const value = metric(item);
                return (
                  <div className="bar-column" key={item.workoutId}>
                    <span className="bar-value">
                      {chartMetric === "rir"
                        ? (item.averageRir?.toFixed(1) ?? "—")
                        : Math.round(value)}
                    </span>
                    <div className="bar-track">
                      <i
                        style={{
                          height: `${(value / maximum) * 100}%`,
                        }}
                      />
                    </div>
                    <span>{dateLabel(item.date)}</span>
                  </div>
                );
              })}
            </div>
            {repsOnly && (
              <p className="chart-note">
                No weight recorded yet. Bar labels show completed reps.
              </p>
            )}
          </section>

          <section className="section-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Session log</span>
                <h2>{history.length} recorded</h2>
              </div>
            </div>
            <div className="session-list">
              {[...history].reverse().map((item) => (
                <HistoryRow
                  item={item}
                  key={item.workoutId}
                  onDelete={() => onDeleteWorkout(item.workoutId)}
                />
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="empty-state small">
          <h2>No completed sets for {exercise?.name}</h2>
          <p>This exercise will appear here after a completed workout.</p>
        </section>
      )}
    </div>
  );
}

function HistoryRow({
  item,
  onDelete,
}: {
  item: ExerciseHistoryPoint;
  onDelete: () => void;
}) {
  return (
    <article className="session-row">
      <div className="session-date">
        <strong>{new Date(item.date).getDate()}</strong>
        <span>
          {new Intl.DateTimeFormat(undefined, { month: "short" }).format(
            item.date,
          )}
        </span>
      </div>
      <div className="session-copy">
        <strong>{item.setSummary}</strong>
        <span>
          Best {formatWeight(item.bestWeight)} · Avg RIR{" "}
          {item.averageRir?.toFixed(1) ?? "—"}
        </span>
        <span>
          {item.workoutName} · {longDateLabel(item.date)}
        </span>
      </div>
      <div className="session-actions">
        {item.progression && (
          <span className={`progression-badge ${item.progression.kind}`}>
            {item.progression.kind === "increase" && "Increase"}
            {item.progression.kind === "hold" && "Hold"}
            {item.progression.kind === "reduce" && "Reduce"}
            {item.progression.kind === "insufficient" && "No decision"}
          </span>
        )}
        <button
          className="icon-button danger-text delete-workout-button"
          onClick={onDelete}
          aria-label={`Delete ${item.workoutName} from ${longDateLabel(item.date)}`}
        >
          ×
        </button>
      </div>
    </article>
  );
}

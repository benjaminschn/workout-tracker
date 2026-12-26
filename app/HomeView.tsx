import { AppState, elapsedWorkoutMs, formatDuration } from "@/lib/workout";
import { countCompletedSets } from "./shared";

export function HomeView({
  state,
  now,
  onStartCustom,
  onShowTemplates,
  onShowHistory,
}: {
  state: AppState;
  now: number;
  onStartCustom: () => void;
  onShowTemplates: () => void;
  onShowHistory: () => void;
}) {
  const latest = [...state.workouts]
    .filter((workout) => workout.status === "completed")
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
  const thisWeek = state.workouts.filter((workout) => {
    const date = workout.endedAt ?? 0;
    return (
      workout.status === "completed" && date >= now - 7 * 24 * 60 * 60 * 1000
    );
  }).length;

  return (
    <div className="page-stack">
      <section className="start-panel">
        <div className="start-visual" aria-hidden="true">
          <span className="pulse-dot" />
          <div className="start-lines">
            <i />
            <i />
            <i />
          </div>
        </div>
        <div>
          <span className="eyebrow">Start a workout</span>
          <p>Build as you go, or follow a routine you already know.</p>
        </div>
        <div className="button-row">
          <button className="primary-button" onClick={onStartCustom}>
            Start custom
          </button>
          <button className="secondary-button" onClick={onShowTemplates}>
            From template
          </button>
        </div>
      </section>

      <div className="metric-grid">
        <article className="metric-card">
          <span>Last 7 days</span>
          <strong>{thisWeek}</strong>
          <small>{thisWeek === 1 ? "workout" : "workouts"}</small>
        </article>
        <article className="metric-card accent">
          <span>Templates</span>
          <strong>{state.templates.length}</strong>
          <small>ready to go</small>
        </article>
      </div>

      <section className="section-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Latest session</span>
            <h2>{latest ? latest.name : "Your first session"}</h2>
          </div>
          {latest && (
            <button className="text-button" onClick={onShowHistory}>
              View history
            </button>
          )}
        </div>
        {latest ? (
          <div className="latest-workout">
            <div className="date-tile">
              <strong>
                {new Date(latest.endedAt ?? latest.startedAt).getDate()}
              </strong>
              <span>
                {new Intl.DateTimeFormat(undefined, { month: "short" }).format(
                  latest.endedAt ?? latest.startedAt,
                )}
              </span>
            </div>
            <div>
              <strong>
                {
                  latest.exercises.filter((exercise) => exercise.completed)
                    .length
                }{" "}
                exercises · {countCompletedSets(latest)} sets
              </strong>
              <span>{formatDuration(elapsedWorkoutMs(latest))}</span>
            </div>
          </div>
        ) : (
          <div className="empty-inline">
            <p>Your completed workouts and progress will appear here.</p>
            <button className="text-button" onClick={onStartCustom}>
              Start now
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

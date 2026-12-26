import { useState } from "react";
import { finished, minutes, phase } from "@/lib/training";
import { records, revise, signal, volume } from "@/lib/analytics";
import {
  formatSetSummary,
  type AppState,
  type WorkoutSession,
  type WorkoutTemplate,
} from "@/lib/workout";

export type Controls = { state: AppState; change: (s: AppState) => void };
const day = (n: number) => new Date(n).toLocaleDateString();
export function Summary({ state, w }: { state: AppState; w: WorkoutSession }) {
  const previous = finished(state).find(
    (p) =>
      p.endedAt! < w.endedAt! &&
      (w.sourceTemplateId
        ? p.sourceTemplateId === w.sourceTemplateId
        : p.name === w.name),
  );
  const delta = previous ? Math.round(volume(w) - volume(previous)) : 0;
  return (
    <div className="summary">
      <b>{Math.round(volume(w))} kg lifted</b>
      {previous && (
        <small>
          {" "}
          · {delta > 0 ? "+" : ""}
          {delta} kg vs last session
        </small>
      )}
      {records(state, w).map((r) => (
        <p key={r}>★ Personal best · {r}</p>
      ))}
    </div>
  );
}
export function Dashboard({
  state,
  start,
}: {
  state: AppState;
  start?: (t: WorkoutTemplate) => void;
}) {
  const all = finished(state);
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = all.filter((w) => w.endedAt! >= +monday);
  const sets = week
    .flatMap((w) => w.exercises)
    .flatMap((e) =>
      e.sets
        .filter((s) => s.completed)
        .map(
          () =>
            state.exercises.find((x) => x.id === e.exerciseId)?.muscle ||
            "Unassigned",
        ),
    );
  const wins = week.flatMap((w) => records(state, w));
  const latest = (t: WorkoutTemplate) =>
    all.find((w) => w.sourceTemplateId === t.id)?.endedAt ?? 0;
  const next = state.templates
    .filter((t) => t.exercises.length)
    .sort((a, b) => latest(a) - latest(b))[0];
  const prior = all.filter((w) => w.sourceTemplateId === next?.id).slice(0, 5);
  const duration = prior.length
    ? Math.round(prior.reduce((sum, w) => sum + minutes(w), 0) / prior.length)
    : Math.ceil(
        (next?.exercises ?? []).reduce(
          (sum, e) => sum + e.setCount * (e.restSeconds + 40),
          0,
        ) / 60,
      );
  const block = phase(state, +new Date());
  const alerts = state.exercises
    .map((e) => ({ name: e.name, msg: signal(state, e.id) }))
    .filter((a) => a.msg);
  if (!next && !all.length && !block) return null;
  return (
    <section className="coach">
      <span className="eyebrow">This week</span>
      <h2>
        {week.length} / {state.preferences.goal ?? 4} sessions · {sets.length}{" "}
        sets
      </h2>
      <div className="days">
        {Array.from("MTWTFSS", (d, i) => {
          const date = new Date(monday);
          date.setDate(date.getDate() + i);
          return (
            <span
              key={i}
              className={
                week.some((w) => day(w.endedAt!) === day(+date))
                  ? "trained"
                  : ""
              }
            >
              {d}
            </span>
          );
        })}
      </div>
      {block && (
        <b>
          Week {block.week} · {block.deload ? "Deload · " : ""}RIR {block.rir}
        </b>
      )}
      {start && next && (
        <button className="primary-button" onClick={() => start(next)}>
          Start {next.name} · {next.exercises.length} exercises · ~{duration}{" "}
          min
        </button>
      )}
      {Array.from(
        new Set([...sets, ...Object.keys(state.preferences.targets ?? {})]),
      ).map((m) => {
        const count = sets.filter((x) => x === m).length;
        const goal = state.preferences.targets?.[m];
        const target = typeof goal === "number" ? goal : 10;
        return (
          <div className="gauge" key={m}>
            {m}
            <progress value={count} max={target} />
            {count}/{target}
          </div>
        );
      })}
      {sets.includes("Unassigned") && (
        <small>Assign muscles and weekly goals in Settings.</small>
      )}
      {wins.length > 0 && (
        <details>
          <summary>★ {wins.length} record performances</summary>
          {wins.map((r, i) => (
            <p key={i}>{r}</p>
          ))}
        </details>
      )}
      {alerts.map((a) => (
        <p key={a.name}>
          <b>{a.name}</b> · {a.msg}
        </p>
      ))}
    </section>
  );
}

function Session({ state, change, w }: { w: WorkoutSession } & Controls) {
  const [edit, setEdit] = useState(false);
  const [open, expand] = useState(false);
  return (
    <details className="coach" onToggle={(ev) => expand(ev.currentTarget.open)}>
      <summary>
        {day(w.endedAt!)} · {w.name} · {minutes(w)} min
      </summary>
      {open && <Summary state={state} w={w} />}
      {!edit ? (
        <>
          {w.exercises.map((e) => (
            <p key={e.id}>
              <b>{e.name}</b> · {formatSetSummary(e.sets)}
            </p>
          ))}
          <button onClick={() => setEdit(true)}>Edit sets</button>
        </>
      ) : (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            const form = new FormData(ev.currentTarget);
            change(
              revise(state, {
                ...w,
                exercises: w.exercises.map((e) => ({
                  ...e,
                  sets: e.sets.map((s) =>
                    !s.completed
                      ? s
                      : {
                          ...s,
                          actualReps: Number(form.get(s.id + "r")),
                          actualWeight: form.get(s.id + "w")
                            ? Number(form.get(s.id + "w"))
                            : null,
                          actualRir: form.get(s.id + "i")
                            ? Number(form.get(s.id + "i"))
                            : null,
                        },
                  ),
                })),
              }),
            );
            setEdit(false);
          }}
        >
          {w.exercises.map((e) => (
            <fieldset key={e.id}>
              <legend>{e.name}</legend>
              {e.sets
                .filter((s) => s.completed)
                .map((s) => (
                  <div className="fields" key={s.id}>
                    <label>
                      Reps
                      <input
                        required
                        type="number"
                        min="0"
                        name={s.id + "r"}
                        defaultValue={s.actualReps}
                      />
                    </label>
                    <label>
                      kg
                      <input
                        type="number"
                        min="0"
                        step="any"
                        name={s.id + "w"}
                        defaultValue={s.actualWeight ?? ""}
                      />
                    </label>
                    <label>
                      RIR (2+)
                      <input
                        type="number"
                        min="0"
                        max="2"
                        name={s.id + "i"}
                        defaultValue={s.actualRir ?? ""}
                      />
                    </label>
                  </div>
                ))}
            </fieldset>
          ))}
          <button>Save corrections</button>{" "}
          <button type="button" onClick={() => setEdit(false)}>
            Cancel
          </button>
        </form>
      )}
    </details>
  );
}
export function Journal(props: Controls) {
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState("");
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const all = finished(props.state);
  function move(n: number) {
    setOffset(offset + n);
    setFilter("");
  }
  return (
    <>
      <Dashboard state={props.state} />
      <div className="coach">
        <div className="fields">
          <button onClick={() => move(-1)}>‹</button>
          <b>
            {month.toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })}
          </b>
          <button onClick={() => move(1)}>›</button>
        </div>
        <div className="days">
          {Array.from("MTWTFSS", (d, i) => (
            <span key={i}>{d}</span>
          ))}
          {Array.from(
            {
              length: new Date(
                month.getFullYear(),
                month.getMonth() + 1,
                0,
              ).getDate(),
            },
            (_, i) => {
              const key = day(
                +new Date(month.getFullYear(), month.getMonth(), i + 1),
              );
              const hit = all.some((w) => day(w.endedAt!) === key);
              return (
                <button
                  key={key}
                  style={{
                    gridColumn: i ? undefined : ((month.getDay() + 6) % 7) + 1,
                  }}
                  disabled={!hit}
                  className={hit ? "trained" : ""}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key === filter ? "" : key)}
                >
                  {i + 1}
                </button>
              );
            },
          )}
        </div>
        {filter && (
          <button onClick={() => setFilter("")}>Clear {filter}</button>
        )}
      </div>
      {all
        .filter((w) => !filter || day(w.endedAt!) === filter)
        .map((w) => (
          <Session key={w.id} {...props} w={w} />
        ))}
    </>
  );
}

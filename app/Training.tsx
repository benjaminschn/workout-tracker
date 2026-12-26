import { useState } from "react";
import { machine, estimate } from "@/lib/training";
import {
  createId,
  normalizeExerciseName,
  createWorkoutExercise,
  updateUnfinishedSetWeights,
  exportJson,
  parseAppStateBackup,
  type Exercise,
  type WorkoutSession,
  type AppState,
} from "@/lib/workout";
import type { Controls } from "./Progress";
function Profile({ e, state, change }: Controls & { e: Exercise }) {
  function patch(fields: Partial<Exercise>) {
    change({
      ...state,
      exercises: state.exercises.map((x) =>
        x.id === e.id ? { ...x, ...fields } : x,
      ),
    });
  }
  return (
    <>
      <label>
        Primary muscle
        <input
          list="muscles"
          placeholder="Chest"
          value={e.muscle ?? ""}
          onChange={(ev) => patch({ muscle: ev.target.value })}
        />
      </label>
      <datalist id="muscles">
        {[
          "Chest",
          "Back",
          "Shoulders",
          "Biceps",
          "Triceps",
          "Quads",
          "Hamstrings",
          "Glutes",
          "Calves",
          "Core",
        ].map((m) => (
          <option key={m}>{m}</option>
        ))}
      </datalist>
      <label>
        Equipment · kg step or list
        <input
          placeholder="2.5 or 5, 10, 17.5, 25"
          value={e.equipment ?? ""}
          onChange={(ev) => patch({ equipment: ev.target.value })}
        />
      </label>
      <label>
        Machine settings & cues
        <input
          placeholder="Seat 4 · neutral grip"
          value={e.note ?? ""}
          onChange={(ev) => patch({ note: ev.target.value })}
        />
      </label>
    </>
  );
}
export function Tools({ state, change, w }: Controls & { w: WorkoutSession }) {
  const current = w.exercises[w.currentExerciseIndex];
  const e = state.exercises.find((p) => p.id === current.exerciseId);
  const next = current.sets.find((s) => !s.completed);
  const weight = next?.actualWeight ?? 0;
  function replace(
    exercises: WorkoutSession["exercises"],
    catalog = state.exercises,
  ) {
    change({
      ...state,
      exercises: catalog,
      workouts: state.workouts.map((x) =>
        x.id === w.id ? { ...w, exercises } : x,
      ),
    });
  }
  function pair(id: string) {
    replace(
      w.exercises.map((x) =>
        x === current
          ? { ...x, partner: id }
          : x.id === id
            ? { ...x, partner: current.id }
            : x.partner && (x.partner === current.id || x.partner === id)
              ? { ...x, partner: undefined }
              : x,
      ),
    );
  }
  function adjust(direction: number) {
    replace(
      w.exercises.map((x) =>
        x === current
          ? updateUnfinishedSetWeights(x, machine(weight, e, direction) || null)
          : x,
      ),
    );
  }
  return (
    <div className="coach">
      <small>
        About {estimate(state, w)} min left{e?.note ? " · " + e.note : ""}
      </small>
      {next && (
        <div className="fields">
          <button aria-label="Decrease load" onClick={() => adjust(-1)}>
            −
          </button>
          <b>{weight ? weight + " kg" : "Bodyweight"}</b>
          <button aria-label="Increase load" onClick={() => adjust(1)}>
            +
          </button>
          {weight > 0 && (
            <button
              onClick={() => {
                const warmups = [0.5, 0.7, 0.85]
                  .map((ratio, i) => ({
                    weight: machine(Math.round(weight * ratio * 2) / 2, e),
                    reps: [8, 5, 3][i],
                    done: false,
                  }))
                  .filter(
                    (a, i, list) =>
                      a.weight > 0 &&
                      a.weight < weight &&
                      list.findIndex((x) => x.weight === a.weight) === i,
                  );
                if (!warmups.length)
                  return alert("No lighter equipment available.");
                replace(
                  w.exercises.map((x) =>
                    x === current ? { ...x, warmups } : x,
                  ),
                );
              }}
            >
              Warm up
            </button>
          )}
        </div>
      )}
      {current.warmups?.map((a) => (
        <label key={a.weight}>
          <input
            type="checkbox"
            checked={a.done}
            onChange={() =>
              replace(
                w.exercises.map((x) =>
                  x === current
                    ? {
                        ...x,
                        warmups: x.warmups?.map((b) =>
                          a === b ? { ...a, done: !a.done } : b,
                        ),
                      }
                    : x,
                ),
              )
            }
          />{" "}
          Warm-up · {a.weight} kg × {a.reps}
        </label>
      ))}
      <details>
        <summary>Equipment, notes & superset</summary>
        {e && <Profile {...{ state, change, e }} />}
        <label>
          Alternate with
          <select
            value={current.partner ?? ""}
            onChange={(ev) => pair(ev.target.value)}
          >
            <option value="">No superset</option>
            {w.exercises
              .filter((x) => x !== current)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Swap for this session
          <select
            value=""
            disabled={current.sets.some((s) => s.completed)}
            onChange={(ev) => {
              let substitute = state.exercises.find(
                (x) => x.id === ev.target.value,
              );
              let catalog = state.exercises;
              if (ev.target.value === "new") {
                const name = prompt("Exercise name")?.trim();
                if (!name) return;
                const normalizedName = normalizeExerciseName(name);
                substitute = catalog.find(
                  (x) => x.normalizedName === normalizedName,
                );
                if (!substitute) {
                  substitute = {
                    name,
                    normalizedName,
                    id: createId("exercise"),
                    createdAt: Date.now(),
                  };
                  catalog = [...catalog, substitute];
                }
                if (w.exercises.some((x) => x.exerciseId === substitute?.id))
                  return alert("Already in this workout.");
              }
              if (!substitute) return;
              replace(
                w.exercises.map((x) =>
                  x !== current
                    ? x
                    : {
                        ...createWorkoutExercise(substitute, x.restSeconds),
                        id: x.id,
                        partner: x.partner,
                        sets: x.sets.map((s) => ({
                          ...s,
                          actualWeight: null,
                          prescribedWeight: null,
                        })),
                      },
                ),
                catalog,
              );
            }}
          >
            <option value="">Choose before logging sets</option>
            <option value="new">New exercise…</option>
            {state.exercises
              .filter((x) => !w.exercises.some((a) => a.exerciseId === x.id))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
      </details>
    </div>
  );
}

export function Training({ state, change }: Controls) {
  const [id, select] = useState("");
  const e = state.exercises.find((x) => x.id === id) ?? state.exercises[0];
  const p = state.preferences;
  const block = p.block ?? { start: "", weeks: "3,2,1,0,D" };
  function patch(fields: Partial<typeof p>) {
    change({ ...state, preferences: { ...p, ...fields } });
  }
  return (
    <details className="coach">
      <summary>Training goals & equipment</summary>
      <label>
        Workouts per week
        <input
          type="number"
          min="1"
          value={p.goal ?? 4}
          onChange={(ev) =>
            patch({ goal: Math.max(1, Number(ev.target.value)) })
          }
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={p.haptics ?? true}
          onChange={(ev) => patch({ haptics: ev.target.checked })}
        />{" "}
        Vibrate on set and timer completion where supported
      </label>
      {e && (
        <>
          <label>
            Exercise
            <select value={e.id} onChange={(ev) => select(ev.target.value)}>
              {state.exercises.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <Profile {...{ state, change, e }} />
          {e.muscle && (
            <label>
              Weekly sets for {e.muscle}
              <input
                type="number"
                min="1"
                value={p.targets?.[e.muscle] ?? 10}
                onChange={(ev) =>
                  patch({
                    targets: {
                      ...p.targets,
                      [e.muscle!]: Math.max(1, Number(ev.target.value)),
                    },
                  })
                }
              />
            </label>
          )}
        </>
      )}
      <h3>Template training block</h3>
      <label>
        Start date · clear to disable
        <input
          type="date"
          value={block.start}
          onChange={(ev) =>
            patch({ block: { ...block, start: ev.target.value } })
          }
        />
      </label>
      <label>
        Weekly RIR targets
        <input
          value={block.weeks}
          onChange={(ev) =>
            patch({ block: { ...block, weeks: ev.target.value } })
          }
        />
      </label>
      <small>
        Separate weeks with commas. Use 0–5 or D for half the sets at about 85%
        load. Logs retain the 2+ bucket.
      </small>
      {!/^[0-5Dd]( *, *[0-5Dd])*$/.test(block.weeks) && (
        <p>Invalid weeks will use template defaults.</p>
      )}
    </details>
  );
}
export function Sync({
  state,
  restore,
}: {
  state: AppState;
  restore: (s: AppState) => Promise<void>;
}) {
  const [message, set] = useState("");
  const [busy, lock] = useState(false);
  return (
    <details className="coach">
      <summary>Manual cloud sync</summary>
      <p>
        Use a private HTTPS file endpoint with GET, PUT, ETag and CORS. This
        sends your full JSON backup including notes. The token goes only to your
        endpoint and is never saved by the app. Sync replaces a snapshot without
        merging.
      </p>
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
          const form = new FormData(ev.currentTarget);
          const url = new URL(String(form.get("url")));
          if (url.protocol !== "https:" || url.username || url.password)
            return set("Use HTTPS without embedded credentials.");
          const token = form.get("token");
          if (token && /[\r\n]/.test(String(token)))
            return set("Invalid token.");
          const headers = new Headers();
          if (token) headers.set("Authorization", "Bearer " + token);
          const push = (ev.nativeEvent as SubmitEvent).submitter?.id === "push";
          const options = {
            signal: AbortSignal.timeout(60000),
            headers,
            redirect: "error",
            cache: "no-store",
            credentials: "omit",
            referrerPolicy: "no-referrer",
          } as const;
          lock(true);
          set("Checking remote file…");
          try {
            const res = await fetch(url, options);
            if (!res.ok && !(push && res.status === 404)) throw Error();
            const remote = res.ok
              ? parseAppStateBackup(await res.text())
              : null;
            if (!push && remote) {
              set("");
              await restore(remote);
              return;
            }
            const tag = res.headers.get("etag");
            if (remote && (!tag || !/^"[^"]*"$/.test(tag)))
              return set("A strong ETag is required to replace a file.");
            if (
              !confirm(
                "Upload all data to " +
                  url.origin +
                  "? " +
                  (remote
                    ? "Replace " + remote.workouts.length + " remote sessions."
                    : "Create a private backup."),
              )
            )
              return set("Cancelled.");
            if (remote && tag) headers.set("If-Match", tag);
            else headers.set("If-None-Match", "*");
            headers.set("Content-Type", "application/json");
            const result = await fetch(url, {
              ...options,
              method: "PUT",
              body: exportJson(state),
            });
            if (!result.ok) throw Error();
            set("Snapshot uploaded.");
          } catch {
            set("Sync failed. Check access, file format and remote changes.");
          } finally {
            lock(false);
          }
        }}
      >
        <label>
          Private file URL
          <input required type="url" name="url" />
        </label>
        <label>
          Optional bearer token
          <input type="password" autoComplete="off" name="token" />
        </label>
        <button disabled={busy}>Download</button>{" "}
        <button disabled={busy} id="push">
          Upload
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}

import {
  estimatedOneRepMax,
  exerciseHistory,
  previousCompletedExercise,
  progressionRecommendation,
  type AppState,
  type WorkoutSession,
} from "./workout";
import { finished } from "./training";

export function volume(w: WorkoutSession) {
  return w.exercises
    .flatMap((e) => e.sets)
    .reduce(
      (sum, s) =>
        sum + (s.completed ? s.actualReps * (s.actualWeight ?? 0) : 0),
      0,
    );
}
export function records(state: AppState, w: WorkoutSession) {
  const result: string[] = [];
  for (const id of new Set(w.exercises.map((e) => e.exerciseId))) {
    const sets = (workout: WorkoutSession) =>
      workout.exercises
        .filter((e) => e.exerciseId === id)
        .flatMap((e) => e.sets.filter((s) => s.completed));
    const past = finished(state)
      .filter((x) => x.endedAt! < w.endedAt!)
      .flatMap(sets);
    const current = sets(w);
    if (!past.length || !current.length) continue;
    const best = (items: typeof past) => [
      Math.max(...items.map((s) => s.actualWeight ?? 0)),
      Math.max(...items.map((s) => s.actualReps)),
      Math.max(...items.map(estimatedOneRepMax)),
    ];
    const old = best(past);
    const wins = best(current).flatMap((n, i) =>
      n > old[i]
        ? [Number(n.toFixed(1)) + [" kg", " reps", " kg est. max"][i]]
        : [],
    );
    if (wins.length)
      result.push(
        w.exercises.find((e) => e.exerciseId === id)!.name +
          " · " +
          wins.join(" / "),
      );
  }
  return result;
}
export function signal(state: AppState, id: string) {
  const points = exerciseHistory(state, id).slice(-4);
  if (points.length < 4 || points.some((p) => !p.estimatedOneRepMax)) return "";
  const values = points.map((p) => p.estimatedOneRepMax);
  if (
    values.every((x, i) => !i || x < values[i - 1]) &&
    values[3] < values[0] * 0.95
  )
    return "Estimated strength fell over four sessions. Check recovery and consider a lighter week.";
  if (Math.max(...values) <= Math.min(...values) * 1.02)
    return "Possible plateau · Four estimates within 2%. Try one more rep at the same weight if effort allows.";
  return "";
}
export function revise(state: AppState, updated: WorkoutSession) {
  const next = {
    ...state,
    workouts: state.workouts.map((w) => (w.id === updated.id ? updated : w)),
  };
  next.workouts = next.workouts.map((w) =>
    w.status !== "completed" || w.endedAt! < updated.endedAt!
      ? w
      : {
          ...w,
          exercises: w.exercises.map((e) => ({
            ...e,
            progression: progressionRecommendation(
              e,
              previousCompletedExercise(next, e.exerciseId, w.endedAt!),
              state.exercises.find((x) => x.id === e.exerciseId),
            ),
          })),
        },
  );
  return next;
}

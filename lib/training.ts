import type { Exercise, AppState, WorkoutSession } from "./workout";

export function loads(e?: Exercise) {
  return [
    ...new Set(
      (e?.equipment ?? "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
}
export function machine(weight: number, e?: Exercise, direction = 0) {
  const steps = loads(e);
  if (!steps.length && !direction) return weight;
  if (steps.length < 2) {
    const step = steps[0] ?? 2.5;
    const units = weight / step;
    return Math.max(
      0,
      Number(
        (
          (direction > 0
            ? Math.floor(units + 1e-8) + 1
            : direction < 0
              ? Math.ceil(units - 1e-8) - 1
              : Math.max(1, Math.round(units))) * step
        ).toFixed(3),
      ),
    );
  }
  if (direction > 0) return steps.find((x) => x > weight) ?? steps.at(-1)!;
  if (direction < 0) return steps.filter((x) => x < weight).at(-1) ?? steps[0];
  return steps.reduce((best, n) =>
    Math.abs(weight - n) < Math.abs(weight - best) ? n : best,
  );
}
export function phase(state: AppState, now: number) {
  const plan = state.preferences.block;
  if (!plan?.start) return;
  const today = new Date(now);
  const week = Math.floor(
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
      Date.parse(plan.start)) /
      604800000,
  );
  const target = plan.weeks.split(",")[week]?.trim();
  if (!target || !/^([0-5]|D)$/i.test(target)) return;
  const deload = target.toUpperCase() === "D";
  return { week: week + 1, deload, rir: deload ? 4 : Number(target) };
}
export function finished(state: AppState) {
  return state.workouts
    .filter((w) => w.status === "completed")
    .sort((a, b) => b.endedAt! - a.endedAt!);
}
export function minutes(w: WorkoutSession) {
  return Math.max(
    1,
    Math.round(
      ((w.endedAt ?? w.pausedAt ?? Date.now()) -
        w.startedAt -
        w.pausedTotalMs) /
        60000,
    ),
  );
}
export function estimate(state: AppState, w: WorkoutSession) {
  const prior = finished(state)
    .filter((x) => x.sourceTemplateId === w.sourceTemplateId)
    .slice(0, 5);
  const count = prior.flatMap((x) =>
    x.exercises.flatMap((e) => e.sets.filter((s) => s.completed)),
  ).length;
  const pace = prior.reduce((sum, x) => sum + minutes(x), 0) / count;
  return Math.ceil(
    w.exercises.reduce(
      (sum, e) =>
        sum +
        e.sets.filter((s) => !s.completed).length *
          (count ? pace : (40 + e.restSeconds) / 60),
      0,
    ),
  );
}

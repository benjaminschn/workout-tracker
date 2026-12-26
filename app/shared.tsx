import { InputHTMLAttributes, useEffect, useRef, useState } from "react";
import {
  AppState,
  SUGGESTED_EXERCISES,
  WorkoutExercise,
  WorkoutSession,
} from "@/lib/workout";

export type ChartMetric = "e1rm" | "volume" | "rir" | "weight";
export type ScreenWakeLockStatus =
  "requesting" | "active" | "off" | "unsupported" | "unavailable";

export const REST_OPTIONS = [30, 60, 90, 120, 180, 240, 300];

export function dateLabel(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
  }).format(value);
}

export function longDateLabel(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value);
}

export function countCompletedSets(workout: WorkoutSession): number {
  return workout.exercises.reduce(
    (total, exercise) =>
      total + exercise.sets.filter((set) => set.completed).length,
    0,
  );
}

export function formatRepTargets(sets: WorkoutExercise["sets"]): string {
  if (sets.length === 0) return "No work sets";
  const targets = sets.map((set) => set.prescribedReps);
  return targets.every((target) => target === targets[0])
    ? `${sets.length} × ${targets[0]}`
    : targets.join(" / ");
}

type NumericInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange"
> & {
  value: number | null;
  onValueChange: (value: string) => void;
};

/**
 * Keeps the user's text intact while the field is active. Converting every
 * keystroke to a number makes React rewrite the input (notably for decimals),
 * which moves the caret to the end in iOS Safari. A text input with a numeric
 * input mode also gives Safari reliable text-selection APIs and the same
 * numeric keyboard without the browser's number-field cursor quirks.
 */
export function NumericInput({
  value,
  onValueChange,
  ...props
}: NumericInputProps) {
  const [draft, setDraft] = useState(() => value?.toString() ?? "");
  const focused = useRef(false);
  const selectOnFirstClick = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value?.toString() ?? "");
  }, [value]);

  return (
    <input
      {...props}
      type="text"
      pattern={props.inputMode === "decimal" ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"}
      value={draft}
      onFocus={(event) => {
        focused.current = true;
        selectOnFirstClick.current = true;
        event.currentTarget.select();
      }}
      onClick={(event) => {
        // A pointer click can place the caret after focus. Re-select once so
        // the first digit replaces the complete value, including on iOS.
        if (selectOnFirstClick.current) {
          event.currentTarget.select();
          selectOnFirstClick.current = false;
        }
      }}
      onChange={(event) => {
        const nextDraft = event.currentTarget.value;
        const normalized = nextDraft.replace(",", ".");
        const valid =
          props.inputMode === "decimal"
            ? /^\d*(?:\.\d*)?$/.test(normalized)
            : /^\d*$/.test(normalized);
        if (!valid) return;
        setDraft(nextDraft);
        if (normalized === "" || Number.isFinite(Number(normalized))) {
          onValueChange(normalized);
        }
      }}
      onBlur={() => {
        focused.current = false;
        selectOnFirstClick.current = false;
        setDraft(value?.toString() ?? "");
      }}
    />
  );
}

export function ExerciseDatalist({ state }: { state: AppState }) {
  const names = Array.from(
    new Set([
      ...state.exercises.map((exercise) => exercise.name),
      ...SUGGESTED_EXERCISES,
    ]),
  );
  return (
    <datalist id="exercise-catalog">
      {names.map((name) => (
        <option value={name} key={name} />
      ))}
    </datalist>
  );
}

import { FormEvent, useState } from "react";
import {
  AppState,
  formatRirLabel,
  formatRirMeaning,
  formatRirSetInstruction,
  TARGET_RIR_OPTIONS,
  TemplateExercise,
  WorkoutTemplate,
} from "@/lib/workout";
import { REST_OPTIONS, NumericInput, ExerciseDatalist } from "./shared";

export function TemplatesView({
  state,
  editingId,
  onEdit,
  onCreate,
  onStart,
  onUpdate,
  onDelete,
  onAddExercise,
}: {
  state: AppState;
  editingId: string | null;
  onEdit: (id: string | null) => void;
  onCreate: () => void;
  onStart: (template: WorkoutTemplate) => void;
  onUpdate: (
    id: string,
    updater: (template: WorkoutTemplate) => WorkoutTemplate,
  ) => void;
  onDelete: (id: string) => void;
  onAddExercise: (
    event: FormEvent,
    templateId: string,
    name: string,
    onDone: () => void,
  ) => void;
}) {
  const template = state.templates.find((item) => item.id === editingId);
  const [exerciseName, setExerciseName] = useState("");

  function updateExerciseFields(
    templateId: string,
    exerciseId: string,
    fields: Partial<TemplateExercise>,
  ) {
    onUpdate(templateId, (current) => ({
      ...current,
      exercises: current.exercises.map((exercise) =>
        exercise.id === exerciseId ? { ...exercise, ...fields } : exercise,
      ),
    }));
  }

  if (template) {
    return (
      <div className="page-stack">
        <button className="back-button" onClick={() => onEdit(null)}>
          ← All templates
        </button>
        <section className="section-card template-editor">
          <label className="field-label">
            Template name
            <input
              value={template.name}
              onChange={(event) =>
                onUpdate(template.id, (current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
          </label>
          <div className="editor-list">
            {template.exercises.map((exercise, exerciseIndex) => (
              <article className="editor-exercise" key={exercise.id}>
                <div className="editor-exercise-heading">
                  <div>
                    <span className="order-number">{exerciseIndex + 1}</span>
                    <strong>{exercise.name}</strong>
                  </div>
                  <button
                    className="icon-button danger-text"
                    aria-label={`Remove ${exercise.name}`}
                    onClick={() =>
                      onUpdate(template.id, (current) => ({
                        ...current,
                        exercises: current.exercises.filter(
                          (item) => item.id !== exercise.id,
                        ),
                      }))
                    }
                  >
                    ×
                  </button>
                </div>
                <div className="prescription-grid">
                  <label>
                    <span>Sets</span>
                    <NumericInput
                      min="1"
                      max="10"
                      inputMode="numeric"
                      value={exercise.setCount}
                      onValueChange={(value) =>
                        updateExerciseFields(template.id, exercise.id, {
                          setCount: Math.max(1, Math.min(10, Number(value))),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Reps from</span>
                    <NumericInput
                      min="1"
                      inputMode="numeric"
                      value={exercise.repMin}
                      onValueChange={(value) => {
                        const repMin = Math.max(1, Number(value));
                        updateExerciseFields(template.id, exercise.id, {
                          repMin,
                          repMax: Math.max(repMin, exercise.repMax),
                        });
                      }}
                    />
                  </label>
                  <label>
                    <span>Reps to</span>
                    <NumericInput
                      min={exercise.repMin}
                      inputMode="numeric"
                      value={exercise.repMax}
                      onValueChange={(value) =>
                        updateExerciseFields(template.id, exercise.id, {
                          repMax: Math.max(exercise.repMin, Number(value)),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Stop at RIR</span>
                    <select
                      value={exercise.targetRir}
                      onChange={(event) =>
                        updateExerciseFields(template.id, exercise.id, {
                          targetRir: Number(event.target.value),
                        })
                      }
                    >
                      {TARGET_RIR_OPTIONS.map((rir) => (
                        <option value={rir} key={rir}>
                          {formatRirLabel(rir)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Baseline kg</span>
                    <NumericInput
                      min="0"
                      step="0.5"
                      inputMode="decimal"
                      placeholder="Bodyweight"
                      value={exercise.targetWeight}
                      onValueChange={(value) => {
                        updateExerciseFields(template.id, exercise.id, {
                          targetWeight: value === "" ? null : Number(value),
                        });
                      }}
                    />
                  </label>
                </div>
                <div className="template-effort-hint">
                  <strong>
                    RIR {formatRirLabel(exercise.targetRir)} ·{" "}
                    {formatRirMeaning(exercise.targetRir)}
                  </strong>
                  <p>{formatRirSetInstruction(exercise.targetRir)}</p>
                  <small>
                    RIR 2 is a practical default. Failure (RIR 0) is optional,
                    not required for progress. Load changes use a 5% nominal
                    suggestion that you can match to the machine during the
                    workout.
                  </small>
                </div>
                <div className="editor-actions">
                  <span className="progression-mode">Double progression</span>
                  <label className="rest-field">
                    Rest
                    <select
                      value={exercise.restSeconds}
                      onChange={(event) =>
                        onUpdate(template.id, (current) => ({
                          ...current,
                          exercises: current.exercises.map((item) =>
                            item.id === exercise.id
                              ? {
                                  ...item,
                                  restSeconds: Number(event.target.value),
                                }
                              : item,
                          ),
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
              </article>
            ))}
          </div>
          <form
            className="add-exercise-form"
            onSubmit={(event) =>
              onAddExercise(event, template.id, exerciseName, () =>
                setExerciseName(""),
              )
            }
          >
            <label className="field-label">
              Add exercise
              <input
                list="exercise-catalog"
                value={exerciseName}
                onChange={(event) => setExerciseName(event.target.value)}
                placeholder="e.g. Back Squat"
              />
            </label>
            <button className="secondary-button" type="submit">
              Add
            </button>
          </form>
          <div className="editor-footer">
            <button
              className="danger-button"
              onClick={() => onDelete(template.id)}
            >
              Delete template
            </button>
            <button
              className="primary-button"
              onClick={() => onStart(template)}
            >
              Start workout
            </button>
          </div>
        </section>
        <ExerciseDatalist state={state} />
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="section-intro">
        <p>Saved routines keep the plan simple when it’s time to train.</p>
        <button className="primary-button compact" onClick={onCreate}>
          + New template
        </button>
      </section>
      {state.templates.length ? (
        <div className="template-grid">
          {state.templates.map((item, index) => (
            <article className="template-card" key={item.id}>
              <span className="template-index">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <span className="eyebrow">
                  {item.exercises.length} exercises
                </span>
                <h2>{item.name || "Untitled template"}</h2>
                <p>
                  {item.exercises.length
                    ? item.exercises
                        .slice(0, 3)
                        .map((exercise) => exercise.name)
                        .join(" · ")
                    : "Add your first exercise"}
                </p>
              </div>
              <div className="button-row">
                <button
                  className="primary-button"
                  disabled={!item.exercises.length}
                  onClick={() => onStart(item)}
                >
                  Start
                </button>
                <button
                  className="secondary-button"
                  onClick={() => onEdit(item.id)}
                >
                  Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            ▤
          </div>
          <h2>No templates yet</h2>
          <p>Create a routine once, then let the app guide you through it.</p>
          <button className="primary-button compact" onClick={onCreate}>
            Create your first template
          </button>
        </section>
      )}
    </div>
  );
}

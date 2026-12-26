import { ChangeEvent, useRef } from "react";
import { StoragePersistenceStatus } from "@/lib/repository";
import { AppState } from "@/lib/workout";
import { ScreenWakeLockStatus, REST_OPTIONS } from "./shared";

export function SettingsView({
  state,
  screenWakeLockStatus,
  onPreventScreenLockChange,
  onRestChange,
  onExportJson,
  onExportCsv,
  onImportJson,
  storagePersistence,
  backupMessage,
}: {
  state: AppState;
  screenWakeLockStatus: ScreenWakeLockStatus;
  onPreventScreenLockChange: (enabled: boolean) => void;
  onRestChange: (seconds: number) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJson: (event: ChangeEvent<HTMLInputElement>) => void;
  storagePersistence: StoragePersistenceStatus | null;
  backupMessage: string;
}) {
  const importInput = useRef<HTMLInputElement>(null);
  const completed = state.workouts.filter(
    (workout) => workout.status === "completed",
  ).length;
  return (
    <div className="page-stack">
      <section className="section-card">
        <div className="settings-row">
          <div>
            <span className="eyebrow">Workout defaults</span>
            <h2>Rest timer</h2>
            <p>
              Used for new exercises. Treat it as a guide: demanding compound
              lifts often need 2–3+ minutes; smaller isolation work may need
              less. Start the next set when you feel ready to repeat the effort.
            </p>
          </div>
          <select
            value={state.preferences.defaultRestSeconds}
            onChange={(event) => onRestChange(Number(event.target.value))}
            aria-label="Default rest time"
          >
            {REST_OPTIONS.map((seconds) => (
              <option value={seconds} key={seconds}>
                {seconds}s
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="section-card">
        <div className="settings-row">
          <div>
            <span className="eyebrow">Display</span>
            <h2>Keep screen awake</h2>
            <p>
              {screenWakeLockStatus === "active"
                ? "Active while Workout Tracker is open and visible."
                : screenWakeLockStatus === "requesting"
                  ? "Requesting permission to keep the display awake…"
                  : screenWakeLockStatus === "unsupported"
                    ? "This browser does not support preventing automatic screen lock."
                    : screenWakeLockStatus === "unavailable"
                      ? "Currently unavailable. The app will try again when you return to it."
                      : "The iPhone can lock normally."}
            </p>
          </div>
          <label className="setting-switch">
            <input
              type="checkbox"
              role="switch"
              checked={state.preferences.preventScreenLock}
              onChange={(event) =>
                onPreventScreenLockChange(event.currentTarget.checked)
              }
            />
            <span aria-hidden="true" />
            <span className="sr-only">Keep screen awake</span>
          </label>
        </div>
      </section>

      <section className="install-card">
        <div className="install-icon" aria-hidden="true">
          ↑
        </div>
        <div>
          <span className="eyebrow">Install on iPhone</span>
          <h2>Keep it on your Home Screen.</h2>
          <p>
            In Safari, tap Share, then “Add to Home Screen.” Your workout data
            stays on this device and the app works offline after your first
            visit.
          </p>
        </div>
      </section>

      <section className="section-card">
        <div className="settings-row">
          <div>
            <span className="eyebrow">Local data protection</span>
            <h2>
              {storagePersistence === "persistent"
                ? "Protected from automatic cleanup"
                : storagePersistence === null
                  ? "Checking storage protection…"
                  : "Backup recommended"}
            </h2>
            <p>
              {storagePersistence === "persistent"
                ? "This device granted persistent storage. Manual deletion, uninstalling, or device loss can still remove your data."
                : storagePersistence === "best-effort"
                  ? "This device may remove local data when storage is low. Keep a JSON backup so your workouts can be restored."
                  : storagePersistence === "unsupported"
                    ? "This browser cannot confirm persistent storage. Keep a JSON backup so your workouts can be restored."
                    : "The app is checking whether this device protects local workout data."}
            </p>
          </div>
          <span
            className={`storage-status ${storagePersistence ?? "checking"}`}
          >
            {storagePersistence === "persistent"
              ? "Protected"
              : storagePersistence === null
                ? "Checking"
                : storagePersistence === "unsupported"
                  ? "Unavailable"
                  : "Best effort"}
          </span>
        </div>
      </section>

      <section className="section-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Your data</span>
            <h2>Export a copy</h2>
          </div>
          <span className="data-count">{completed} workouts</span>
        </div>
        <p className="section-copy">
          JSON contains your complete backup. CSV gives you one row per
          completed set for analysis in a spreadsheet.
        </p>
        <div className="export-grid">
          <button className="export-button" onClick={onExportJson}>
            <span className="export-icon" aria-hidden="true">
              {"{ }"}
            </span>
            <span>
              <strong>Export JSON</strong>
              <small>Complete backup</small>
            </span>
            <span aria-hidden="true">↓</span>
          </button>
          <button className="export-button" onClick={onExportCsv}>
            <span className="export-icon" aria-hidden="true">
              ≡
            </span>
            <span>
              <strong>Export CSV</strong>
              <small>Workout sets</small>
            </span>
            <span aria-hidden="true">↓</span>
          </button>
          <button
            className="export-button"
            onClick={() => importInput.current?.click()}
          >
            <span className="export-icon" aria-hidden="true">
              ↑
            </span>
            <span>
              <strong>Import JSON</strong>
              <small>Restore a backup</small>
            </span>
            <span aria-hidden="true">›</span>
          </button>
          <input
            ref={importInput}
            className="sr-only"
            type="file"
            accept=".json,application/json"
            onChange={onImportJson}
            aria-label="Choose a Workout Tracker JSON backup"
          />
        </div>
        {backupMessage && (
          <p className="backup-message" role="status">
            {backupMessage}
          </p>
        )}
        <p className="privacy-note">
          <span aria-hidden="true">●</span> Private by design. Nothing is
          uploaded to an account or cloud database.
        </p>
      </section>
    </div>
  );
}

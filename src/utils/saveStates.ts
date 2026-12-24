// Regeln für Speicherstände: Angaben, Aufbewahrung, Änderungserkennung und Laden eines einzelnen Rennens.

export type SaveStateKind = "manual" | "auto" | "safety";

export type SaveStateDetails = {
  kind: SaveStateKind;
  eventId?: string;
  eventName?: string;
  raceName?: string;
  raceDate?: string;
  note?: string;
};

export const MAX_MANUAL_SAVE_STATES = 100;
export const MAX_AUTO_SAVE_STATES = 10;
export const MAX_SAFETY_SAVE_STATES = 10;
export const MAX_NOTE_LENGTH = 500;
export const AUTO_SAVE_INTERVAL_MS = 60 * 1000;
export const AUTO_SAVE_STATE_INTERVAL_MS = 10 * 60 * 1000;

type StoredSaveState = Partial<SaveStateDetails> & { id: string; createdAt: string };

const clean = (value: unknown, maxLength: number) => String(value ?? "").trim().slice(0, maxLength) || undefined;

// Einträge ohne Art stammen aus der früheren Backup-Liste und wurden von Hand erstellt.
export const normalizeSaveStateDetails = (raw: any): SaveStateDetails => ({
  kind: raw?.kind === "auto" || raw?.kind === "safety" ? raw.kind : "manual",
  eventId: clean(raw?.eventId, 80),
  eventName: clean(raw?.eventName, 120),
  raceName: clean(raw?.raceName, 40),
  raceDate: clean(raw?.raceDate, 10),
  note: clean(raw?.note, MAX_NOTE_LENGTH),
});

// Manuelle Stände werden nie automatisch gelöscht. Nur die ältesten automatischen fallen weg.
export const applySaveStateRetention = <T extends StoredSaveState>(items: T[]): { kept: T[]; removed: T[] } => {
  const sorted = items.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const limits: Record<string, number> = { auto: MAX_AUTO_SAVE_STATES, safety: MAX_SAFETY_SAVE_STATES };
  const counts: Record<string, number> = {};
  const kept: T[] = [];
  const removed: T[] = [];
  for (const item of sorted) {
    const kind = item.kind || "manual";
    counts[kind] = (counts[kind] || 0) + 1;
    (counts[kind] > (limits[kind] ?? Infinity) ? removed : kept).push(item);
  }
  return { kept, removed };
};

// Diese Werte ändern sich schon durch Speichern oder Blättern und sind keine Änderung am Rennen.
const VOLATILE_KEY_SUFFIXES = ["bmx_last_save_at", "bmx_last_online_save_at", "bmx_change_log", "bmx_backup_history", "bmx_selected_race"];

export const getSaveStateFingerprint = (backup: { managedEvents?: any[]; riders?: any[]; appData?: any[] }) => {
  const text = JSON.stringify([
    backup.managedEvents || [],
    backup.riders || [],
    (backup.appData || [])
      .filter((row) => !VOLATILE_KEY_SUFFIXES.some((suffix) => String(row?.key || "").endsWith(suffix)))
      .sort((a, b) => (String(a.key) < String(b.key) ? -1 : 1)),
  ]);
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  return `${text.length}-${(first >>> 0).toString(36)}-${(second >>> 0).toString(36)}`;
};

const riderBelongsToEvent = (rider: any, eventId: string) => String(rider?.eventId || "legacy") === eventId;

const rowBelongsToEvent = (row: any, eventId: string) => {
  const key = String(row?.key || "");
  return eventId === "legacy" ? !key.startsWith("bmx_event_") : key.startsWith(`bmx_event_${eventId}_`);
};

export const backupContainsEvent = (backup: any, eventId?: string) =>
  Boolean(eventId) && Array.isArray(backup?.managedEvents) && backup.managedEvents.some((event: any) => String(event?.id) === eventId);

// Übernimmt nur ein Rennen / eine Rennserie aus dem Speicherstand. Alle anderen Rennen bleiben, wie sie jetzt sind.
export const mergeEventFromBackup = (current: any, backup: any, eventId: string) => {
  if (!backupContainsEvent(backup, eventId)) throw new Error("Dieses Rennen ist im Speicherstand nicht enthalten.");
  return {
    ...current,
    managedEvents: [
      ...current.managedEvents.filter((event: any) => String(event?.id) !== eventId),
      ...backup.managedEvents.filter((event: any) => String(event?.id) === eventId),
    ],
    riders: [
      ...current.riders.filter((rider: any) => !riderBelongsToEvent(rider, eventId)),
      ...backup.riders.filter((rider: any) => riderBelongsToEvent(rider, eventId)),
    ],
    appData: [
      ...current.appData.filter((row: any) => !rowBelongsToEvent(row, eventId)),
      ...backup.appData.filter((row: any) => rowBelongsToEvent(row, eventId)),
    ],
  };
};

import React, { useState } from "react";
import { MAX_AUTO_SAVE_STATES, MAX_NOTE_LENGTH, type SaveStateDetails } from "../utils/saveStates";
import type { OnlineBackupListItem, OnlineStorageStatus } from "../utils/onlineStorage";

type ActionResult = { ok: boolean; message?: string };
type EventOption = { id: string; name: string; races: string[] };

export type LoadTarget = { type: "latest"; updatedAt?: string; savedByDevice?: string } | { type: "saved"; item: OnlineBackupListItem };
export type LoadScope = "all" | "event";

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 2000,
  background: "rgba(16, 24, 40, 0.6)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 18,
};
const dialogStyle: React.CSSProperties = {
  width: "min(620px, 96vw)",
  maxHeight: "92vh",
  overflowY: "auto",
  borderRadius: 24,
  background: "#fff",
  color: "#101828",
  boxShadow: "0 24px 60px rgba(16,24,40,0.35)",
  padding: "24px 26px",
  boxSizing: "border-box",
};
const fieldStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  minHeight: 48,
  marginTop: 6,
  padding: "10px 12px",
  borderRadius: 12,
  border: "1px solid #d0d5dd",
  background: "#fff",
  color: "#101828",
  fontSize: 16,
  fontFamily: "inherit",
  boxSizing: "border-box",
};
const labelStyle: React.CSSProperties = { display: "block", fontWeight: 700, fontSize: 14 };
const buttonStyle: React.CSSProperties = {
  minHeight: 48,
  padding: "0 18px",
  borderRadius: 12,
  border: "1px solid #d0d5dd",
  background: "#fff",
  color: "#101828",
  fontWeight: 700,
  fontSize: 15,
  cursor: "pointer",
};
const primaryStyle: React.CSSProperties = { ...buttonStyle, border: "none", background: "#2563eb", color: "#fff" };
const errorStyle: React.CSSProperties = {
  marginTop: 14,
  padding: "10px 12px",
  borderRadius: 12,
  background: "#fef3f2",
  border: "1px solid #fecdca",
  color: "#b42318",
  fontWeight: 700,
};
const mutedStyle: React.CSSProperties = { color: "#475467", fontSize: 14, lineHeight: 1.4 };

const formatDate = (value?: string) => {
  const [year, month, day] = String(value || "").split("-");
  return day ? `${day}.${month}.${year}` : "";
};
const kindLabel = (kind: string) => (kind === "manual" ? "Manuell" : kind === "safety" ? "Automatisch · Sicherung" : "Automatisch");

export function BusyOverlay({ message }: { message: string }) {
  return (
    <div role="alert" aria-live="assertive" style={{ ...overlayStyle, zIndex: 2100 }}>
      <div style={{ ...dialogStyle, width: "auto", fontWeight: 800, fontSize: 17 }}>{message}</div>
    </div>
  );
}

export function SaveStateDialog({ events, initial, onSave, onExportFile, onClose }: {
  events: EventOption[];
  initial: { eventId: string; raceName: string; raceDate: string };
  onSave: (details: SaveStateDetails) => Promise<ActionResult>;
  onExportFile: () => Promise<void>;
  onClose: () => void;
}) {
  const [eventId, setEventId] = useState(initial.eventId);
  const [raceName, setRaceName] = useState(initial.raceName);
  const [raceDate, setRaceDate] = useState(initial.raceDate);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const selectedEvent = events.find((event) => event.id === eventId);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const result = await onSave({ kind: "manual", eventId, eventName: selectedEvent?.name, raceName, raceDate, note });
    if (result.ok) return onClose();
    setError(result.message || "Speichern fehlgeschlagen.");
    setSaving(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Speicherstand speichern" style={overlayStyle}>
      <form onSubmit={submit} style={dialogStyle}>
        <h2 style={{ margin: "0 0 4px", fontSize: 24 }}>Speicherstand speichern</h2>
        <div style={{ ...mutedStyle, marginBottom: 16 }}>Der Stand wird online gespeichert und erscheint auf der Startseite unter «Speicherstände».</div>
        <div style={{ display: "grid", gap: 14 }}>
          <label style={labelStyle}>
            Rennen / Rennserie
            <select value={eventId} onChange={(e) => { setEventId(e.target.value); setRaceName(""); }} style={fieldStyle}>
              <option value="">Alle Rennen (allgemein)</option>
              {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
            </select>
          </label>
          {selectedEvent && selectedEvent.races.length > 1 && (
            <label style={labelStyle}>
              Race
              <select value={raceName} onChange={(e) => setRaceName(e.target.value)} style={fieldStyle}>
                <option value="">Ganze Serie</option>
                {selectedEvent.races.map((race) => <option key={race} value={race}>{race}</option>)}
              </select>
            </label>
          )}
          <label style={labelStyle}>
            Datum
            <input type="date" value={raceDate} onChange={(e) => setRaceDate(e.target.value)} style={fieldStyle} />
          </label>
          <label style={labelStyle}>
            Bemerkungen
            <textarea value={note} maxLength={MAX_NOTE_LENGTH} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Stand nach Moto 2" style={{ ...fieldStyle, resize: "vertical" }} />
          </label>
        </div>
        {error && (
          <div role="alert" style={errorStyle}>
            {error}
            <div style={{ marginTop: 8 }}>
              <button type="button" onClick={() => void onExportFile()} style={buttonStyle}>Stattdessen als Datei sichern</button>
            </div>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
          <button type="button" onClick={onClose} disabled={saving} style={buttonStyle}>Abbrechen</button>
          <button type="submit" disabled={saving} style={{ ...primaryStyle, opacity: saving ? 0.6 : 1 }}>{saving ? "Wird gespeichert ..." : "Online speichern"}</button>
        </div>
      </form>
    </div>
  );
}

export function LoadStateDialog({ target, formatDateTime, onLoad, onClose }: {
  target: LoadTarget;
  formatDateTime: (iso?: string) => string;
  onLoad: (scope: LoadScope) => Promise<ActionResult>;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const item = target.type === "saved" ? target.item : null;
  const eventName = item?.eventId ? item.eventName : "";

  const load = async (scope: LoadScope) => {
    setLoading(true);
    setError("");
    const result = await onLoad(scope);
    // Nach dem Laden startet die App neu, bis dahin bleibt der Dialog gesperrt.
    if (result.ok) return;
    setError(result.message || "Laden fehlgeschlagen.");
    setLoading(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Speicherstand laden" style={overlayStyle}>
      <div style={dialogStyle}>
        <h2 style={{ margin: "0 0 4px", fontSize: 24 }}>Speicherstand laden</h2>
        <div style={{ fontWeight: 800, marginTop: 10 }}>{item ? item.label : "Letzter automatischer Stand"}</div>
        <div style={mutedStyle}>Gespeichert: {formatDateTime(item ? item.createdAt : target.type === "latest" ? target.updatedAt : "")}</div>
        {item?.note && <div style={{ marginTop: 8, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.note}</div>}
        <p style={mutedStyle}>
          {eventName
            ? <>«Nur dieses Rennen» ersetzt nur «{eventName}»{item?.raceName ? " mit allen Races dieser Serie" : ""}, alle anderen Rennen bleiben unverändert. «Alles laden» ersetzt sämtliche Rennen und Teilnehmer auf diesem Gerät.</>
            : <>Alle Rennen und Teilnehmer auf diesem Gerät werden durch diesen Stand ersetzt.</>}
          {" "}Dein jetziger Stand wird vorher automatisch online gesichert.
        </p>
        {error && <div role="alert" style={errorStyle}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
          <button type="button" onClick={onClose} disabled={loading} style={buttonStyle}>Abbrechen</button>
          <button type="button" onClick={() => void load("all")} disabled={loading} style={eventName ? buttonStyle : primaryStyle}>{loading && !eventName ? "Wird geladen ..." : "Alles laden"}</button>
          {eventName && <button type="button" onClick={() => void load("event")} disabled={loading} style={primaryStyle}>{loading ? "Wird geladen ..." : "Nur dieses Rennen"}</button>}
        </div>
      </div>
    </div>
  );
}

export function SaveStateList({ items, latest, formatDateTime, onLoad, onDelete }: {
  items: OnlineBackupListItem[];
  latest: OnlineStorageStatus | null;
  formatDateTime: (iso?: string) => string;
  onLoad: (target: LoadTarget) => void;
  onDelete: (item: OnlineBackupListItem) => void;
}) {
  const [filter, setFilter] = useState<"all" | "manual" | "auto">("all");
  const manualCount = items.filter((item) => item.kind === "manual").length;
  const visible = items.filter((item) => filter === "all" || (filter === "manual") === (item.kind === "manual"));
  const filters = [
    { key: "all" as const, label: "Alle" },
    { key: "manual" as const, label: `Manuell (${manualCount})` },
    { key: "auto" as const, label: `Automatisch (${items.length - manualCount})` },
  ];
  const rowStyle: React.CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    alignItems: "center",
    justifyContent: "space-between",
    border: "1px solid #e4e7ec",
    borderRadius: 14,
    padding: 14,
    background: "#fff",
  };
  const badge = (kind: string) => (
    <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", background: kind === "manual" ? "#eff6ff" : "#f2f4f7", color: kind === "manual" ? "#1d4ed8" : "#475467" }}>{kindLabel(kind)}</span>
  );

  return (
    <div>
      <div role="group" aria-label="Speicherstände filtern" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {filters.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} style={filter === key ? { ...primaryStyle, minHeight: 44 } : { ...buttonStyle, minHeight: 44 }}>{label}</button>
        ))}
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {filter !== "manual" && latest?.exists && (
          <div style={{ ...rowStyle, background: "#ecfdf3", borderColor: "#abefc6" }}>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><strong>Letzter automatischer Stand</strong>{badge("auto")}</div>
              <div style={{ ...mutedStyle, marginTop: 4 }}>Gespeichert: {formatDateTime(latest.updatedAt)}{latest.savedByDevice ? ` · ${latest.savedByDevice}` : ""}</div>
            </div>
            <button type="button" onClick={() => onLoad({ type: "latest", updatedAt: latest.updatedAt, savedByDevice: latest.savedByDevice })} style={buttonStyle}>Laden</button>
          </div>
        )}
        {visible.map((item) => (
          <div key={item.id} style={rowStyle}>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <strong style={{ overflowWrap: "anywhere" }}>{item.label}{item.raceDate ? ` · ${formatDate(item.raceDate)}` : ""}</strong>
                {badge(item.kind)}
              </div>
              {item.note && <div style={{ marginTop: 4, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.note}</div>}
              <div style={{ ...mutedStyle, marginTop: 4 }}>
                Gespeichert: {formatDateTime(item.createdAt)}{item.savedByDevice ? ` · ${item.savedByDevice}` : ""} · {item.riderCount ?? "?"} Teilnehmer-Einträge
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => onLoad({ type: "saved", item })} style={buttonStyle}>Laden</button>
              <button type="button" onClick={() => onDelete(item)} style={{ ...buttonStyle, color: "#b42318", borderColor: "#fecdca" }}>Löschen</button>
            </div>
          </div>
        ))}
        {visible.length === 0 && !(filter !== "manual" && latest?.exists) && (
          <div style={{ ...rowStyle, borderStyle: "dashed", color: "#475467" }}>Noch keine Speicherstände vorhanden.</div>
        )}
      </div>
      <p style={mutedStyle}>Manuelle Speicherstände bleiben, bis du sie löschst. Von den automatischen bleiben die neusten {MAX_AUTO_SAVE_STATES}.</p>
    </div>
  );
}

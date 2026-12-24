import React, { useEffect, useMemo, useState } from "react"

type Rider = {
  riderId?: string
  id?: string
  participantId?: string
  masterId?: string
  name: string
  plate: string | number
  club?: string
  category?: string
  birthYear?: number | string
  jahrgang?: number | string
  gender?: string
  geschlecht?: string
  startPos?: number
}

type ResultStatus = "" | "DNF" | "DNS" | "DSQ"

type ResultRow = {
  riderId: string
  participantId?: string
  masterId?: string
  name: string
  plate: string | number
  club?: string
  category?: string
  birthYear?: number | string
  gender?: string
  rank: number
  points: number
  status?: ResultStatus
}

type SaveMeta = {
  confirmed?: boolean
}

type Props = {
  heat: Rider[]
  value?: ResultRow[]
  onSave: (data: ResultRow[], meta?: SaveMeta) => void
  allowUnlimitedSelectedRows?: boolean
}

const ROW_HEIGHT = 30
const BOX_MIN_HEIGHT = 8 * ROW_HEIGHT + 34

export default function HeatInput({ heat, value = [], onSave, allowUnlimitedSelectedRows = false }: Props) {
  const [selected, setSelected] = useState<ResultRow[]>([])
  const [confirmOpen, setConfirmOpen] = useState(false)

  const colors = {
    cardBg: "#ffffff",
    cardBorder: "#d8e0e6",
    title: "#1f2a37",
    greenBtn: "#2fa84f",
    greenBtnText: "#ffffff",
    blueBtn: "#2d6cdf",
    redBtn: "#d64545",
    softBlue: "#eef4ff",
    softGreen: "#eefaf1",
    softRed: "#fff1f1",
    softOrange: "#fff7e6"
  }

  const getStatusOrder = (status?: ResultStatus) => {
    if (status === "DNF") return 1
    if (status === "DSQ") return 2
    if (status === "DNS") return 3
    return 0
  }

  const normalizeStatus = (status: any): ResultStatus => {
    const normalized = String(status || "").toUpperCase()
    if (normalized === "DNF" || normalized === "DNS" || normalized === "DSQ") return normalized
    return ""
  }

  const rebuildRanks = (arr: ResultRow[]) => {
    const withOriginalIndex = arr.map((r, index) => ({ ...r, _originalIndex: index }))
    const ordered = [...withOriginalIndex].sort((a: any, b: any) => {
      const statusDiff = getStatusOrder(a.status) - getStatusOrder(b.status)
      if (statusDiff !== 0) return statusDiff
      return a._originalIndex - b._originalIndex
    })

    let finishRank = 1
    return ordered.map((r: any, index) => {
      const status = normalizeStatus(r.status)
      const rank = index + 1
      let points = rank

      if (status === "") {
        points = finishRank
        finishRank += 1
      } else if (status === "DNF") {
        points = 10
      } else if (status === "DNS") {
        points = 10
      } else {
        points = 0
      }

      const { _originalIndex, ...clean } = r
      return {
        ...clean,
        status,
        rank,
        points
      }
    })
  }

  useEffect(() => {
    const normalized: ResultRow[] = (value || []).map((r: any, index: number) => ({
      riderId: String(r.riderId ?? r.id ?? ""),
      participantId: r.participantId ? String(r.participantId) : undefined,
      masterId: r.masterId ? String(r.masterId) : undefined,
      name: r.name,
      plate: r.plate,
      club: r.club || "",
      category: r.category || "",
      birthYear: r.birthYear || r.jahrgang || "",
      gender: r.gender || r.geschlecht || "",
      rank: r.rank ?? index + 1,
      points: r.points ?? index + 1,
      status: normalizeStatus(r.status)
    }))

    setSelected(rebuildRanks(normalized))
  }, [value])

  const selectedIds = useMemo(() => {
    return new Set(selected.map(r => String(r.riderId)))
  }, [selected])

  const normalizeRider = (r: Rider): Omit<ResultRow, "rank" | "points" | "status"> => ({
    riderId: String(r.riderId ?? r.id ?? ""),
    participantId: r.participantId ? String(r.participantId) : undefined,
    masterId: r.masterId ? String(r.masterId) : undefined,
    name: r.name,
    plate: r.plate,
    club: r.club || "",
    category: r.category || "",
    birthYear: r.birthYear || r.jahrgang || "",
    gender: r.gender || r.geschlecht || ""
  })

  const applyChange = (next: ResultRow[], options: { openConfirmation?: boolean; persistPartial?: boolean } = {}) => {
    const updated = rebuildRanks(next)
    setSelected(updated)

    const isComplete = heat.length > 0 && updated.length >= heat.length
    if (isComplete) {
      if (options.openConfirmation !== false) setConfirmOpen(true)
      return updated
    }

    setConfirmOpen(false)
    if (options.persistPartial !== false) onSave(updated, { confirmed: false })
    return updated
  }

  const addRider = (r: Rider) => {
    const rider = normalizeRider(r)
    if (!rider.riderId) return
    if (selectedIds.has(rider.riderId)) return

    applyChange([
      ...selected,
      {
        ...rider,
        rank: selected.length + 1,
        points: selected.length + 1,
        status: ""
      }
    ])
  }

  const removeRider = (index: number) => {
    applyChange(selected.filter((_, i) => i !== index))
  }

  const moveRider = (index: number, dir: number, inModal = false) => {
    const newIndex = index + dir
    if (newIndex < 0 || newIndex >= selected.length) return
    const copy = [...selected]
    ;[copy[index], copy[newIndex]] = [copy[newIndex], copy[index]]
    const updated = rebuildRanks(copy)
    setSelected(updated)
    if (!inModal && updated.length < heat.length) {
      onSave(updated, { confirmed: false })
    } else if (!inModal && updated.length >= heat.length) {
      setConfirmOpen(true)
    }
  }

  const setStatus = (index: number, status: ResultStatus, inModal = false) => {
    const copy = [...selected]
    const current = normalizeStatus(copy[index]?.status)
    copy[index] = { ...copy[index], status: current === status ? "" : status }
    const updated = rebuildRanks(copy)
    setSelected(updated)
    if (!inModal && updated.length < heat.length) {
      onSave(updated, { confirmed: false })
    } else if (!inModal && updated.length >= heat.length) {
      setConfirmOpen(true)
    }
  }

  const confirmResult = () => {
    const confirmed = rebuildRanks(selected)
    if (heat.length > 0 && confirmed.length < heat.length) return
    setSelected(confirmed)
    setConfirmOpen(false)
    onSave(confirmed, { confirmed: true })
  }

  const [statusMode, setStatusMode] = useState<ResultStatus>("")
  const [tapOrder, setTapOrder] = useState<string[]>([])

  const toggleStatusMode = (status: ResultStatus) => {
    setStatusMode((current) => (current === status ? "" : status))
  }

  const handleTileTap = (r: Rider) => {
    const rider = normalizeRider(r)
    if (!rider.riderId) return
    const existingIndex = selected.findIndex((row) => String(row.riderId) === rider.riderId)

    if (statusMode) {
      if (existingIndex >= 0) {
        setStatus(existingIndex, statusMode)
      } else {
        applyChange([
          ...selected,
          { ...rider, rank: selected.length + 1, points: selected.length + 1, status: statusMode }
        ])
        setTapOrder((prev) => [...prev, rider.riderId])
      }
      setStatusMode("")
      return
    }

    if (existingIndex >= 0) return
    addRider(r)
    setTapOrder((prev) => [...prev, rider.riderId])
  }

  const undoLast = () => {
    if (selected.length === 0) return
    const remainingTaps = tapOrder.filter((id) => selected.some((row) => String(row.riderId) === id))
    const lastId = remainingTaps[remainingTaps.length - 1]
    const index = lastId ? selected.findIndex((row) => String(row.riderId) === lastId) : selected.length - 1
    setTapOrder(remainingTaps.slice(0, -1))
    removeRider(index >= 0 ? index : selected.length - 1)
  }

  const touchButton: React.CSSProperties = {
    minHeight: 48,
    minWidth: 48,
    padding: "0 16px",
    borderRadius: 12,
    border: "1px solid #d0d5dd",
    background: "#fff",
    color: "#101828",
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer",
    touchAction: "manipulation"
  }

  const statusModeButton = (status: ResultStatus): React.CSSProperties => ({
    ...touchButton,
    background: statusMode === status ? "#d92d20" : "#fff",
    color: statusMode === status ? "#fff" : "#b42318",
    border: statusMode === status ? "1px solid #d92d20" : "1px solid #fda29b"
  })

  const isComplete = heat.length > 0 && selected.length >= heat.length
  const extraSelected = allowUnlimitedSelectedRows
    ? selected.filter((row) => !(heat || []).some((r) => String(r.riderId ?? r.id ?? "") === String(row.riderId)))
    : []

  const renderTile = (r: Rider, key: string) => {
    const riderId = String(r.riderId ?? r.id ?? "")
    const index = selected.findIndex((row) => String(row.riderId) === riderId)
    const row = index >= 0 ? selected[index] : null
    const status = row?.status || ""
    const isSelected = !!row
    const background = status ? "#fef3f2" : isSelected ? "#eff4ff" : "#fff"
    const border = status ? "2px solid #f04438" : isSelected ? "2px solid #2563eb" : "1px solid #d0d5dd"
    const disabled = isSelected && !statusMode

    return (
      <button
        key={key}
        type="button"
        onClick={() => handleTileTap(r)}
        aria-pressed={isSelected}
        aria-label={`#${r.plate} ${r.name}${status ? ` ${status}` : isSelected ? ` Rang ${index + 1}` : ""}`}
        style={{
          position: "relative",
          minHeight: 132,
          borderRadius: 16,
          background,
          border,
          color: "#101828",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "flex-end",
          gap: 4,
          padding: 14,
          textAlign: "left",
          cursor: disabled ? "default" : "pointer",
          touchAction: "manipulation",
          boxShadow: isSelected ? "none" : "0 1px 2px rgba(16,24,40,0.06)",
          fontFamily: "inherit"
        }}
      >
        {isSelected && (
          <span
            style={{
              position: "absolute",
              top: 10,
              right: 10,
              minWidth: 40,
              height: 40,
              padding: "0 6px",
              boxSizing: "border-box",
              borderRadius: 20,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 17,
              color: "#fff",
              background: status ? "#d92d20" : "#2563eb"
            }}
          >
            {status || `${index + 1}.`}
          </span>
        )}
        <span style={{ fontSize: 30, fontWeight: 800, lineHeight: 1 }}>#{r.plate}</span>
        <span style={{ fontSize: 15, fontWeight: 600, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
        <span style={{ fontSize: 12, color: "#475467", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {r.startPos ? `Gate ${r.startPos} · ` : ""}{r.club || "-"}
        </span>
      </button>
    )
  }

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <strong style={{ color: colors.title, fontSize: 17 }}>Zieleinlauf erfassen</strong>
          <div style={{ marginTop: 4, fontSize: 13, color: "#475467" }}>
            {statusMode
              ? `${statusMode}: jetzt den betroffenen Fahrer antippen.`
              : "Fahrer in der Reihenfolge antippen, wie sie durchs Ziel kommen."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => toggleStatusMode("DNF")} aria-pressed={statusMode === "DNF"} style={statusModeButton("DNF")}>DNF</button>
          <button type="button" onClick={() => toggleStatusMode("DNS")} aria-pressed={statusMode === "DNS"} style={statusModeButton("DNS")}>DNS</button>
          <button type="button" onClick={() => toggleStatusMode("DSQ")} aria-pressed={statusMode === "DSQ"} style={statusModeButton("DSQ")}>DSQ</button>
          <button type="button" onClick={undoLast} disabled={selected.length === 0} style={{ ...touchButton, opacity: selected.length === 0 ? 0.45 : 1 }}>↶ Rückgängig</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
        {(heat || []).map((r, index) => renderTile(r, String(r.riderId ?? r.id ?? `slot-${index}`)))}
      </div>

      {extraSelected.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 13, color: "#475467" }}>
          Zusätzlich erfasst: {extraSelected.map((row) => `#${row.plate} ${row.name}`).join(", ")}
        </div>
      )}

      <div
        style={{
          marginTop: 14,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          background: "#fff",
          border: "1px solid #e4e7ec",
          borderRadius: 14,
          padding: "12px 16px"
        }}
      >
        <span style={{ fontSize: 14, color: "#475467" }}>
          <b style={{ color: "#101828" }}>{selected.length} von {heat.length}</b> erfasst
        </span>
        <span style={{ fontSize: 12, color: "#667085", flex: "1 1 240px" }}>
          DNF und DNS zählen je 10 Rangpunkte, DSQ 50. Ab 2× DNS oder bei 3× DNF in den Vorläufen scheidet der Fahrer aus.
        </span>
        <button
          type="button"
          onClick={() => {
            if (isComplete) {
              setConfirmOpen(true)
            } else {
              onSave(rebuildRanks(selected), { confirmed: false })
            }
          }}
          style={{
            ...touchButton,
            minHeight: 52,
            padding: "0 22px",
            border: "none",
            background: isComplete ? "#2563eb" : "#eef2f6",
            color: isComplete ? "#fff" : "#344054",
            whiteSpace: "nowrap"
          }}
        >
          {isComplete ? "Reihenfolge prüfen" : "Zwischenspeichern"}
        </button>
      </div>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zieleinlauf bestätigen"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 2000,
            background: "rgba(16, 24, 40, 0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 18
          }}
        >
          <div
            style={{
              width: "min(780px, 96vw)",
              maxHeight: "92vh",
              overflowY: "auto",
              borderRadius: 24,
              background: "#fff",
              boxShadow: "0 24px 60px rgba(16,24,40,0.35)",
              padding: "24px 26px",
              boxSizing: "border-box"
            }}
          >
            <h2 style={{ margin: "0 0 4px", color: "#101828", fontSize: 24 }}>Zieleinlauf bestätigen</h2>
            <div style={{ color: "#475467", marginBottom: 12, fontSize: 14 }}>
              Reihenfolge und Status kontrollieren. Erst mit „Reihenfolge stimmt“ wird der Lauf gespeichert.
            </div>

            <div style={{ display: "grid", gap: 8 }}>
              {selected.map((r, index) => (
                <div
                  key={r.riderId}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 10,
                    minHeight: 54,
                    padding: "4px 10px",
                    borderRadius: 14,
                    border: r.status ? "1px solid #fda29b" : "1px solid #e4e7ec",
                    background: r.status ? "#fef3f2" : "#f9fafb"
                  }}
                >
                  <span
                    style={{
                      width: 54,
                      height: 42,
                      borderRadius: 10,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 800,
                      fontSize: 17,
                      color: "#fff",
                      background: r.status ? "#d92d20" : "#2563eb"
                    }}
                  >
                    {r.status || `${index + 1}.`}
                  </span>
                  <span style={{ width: 70, fontSize: 22, fontWeight: 800 }}>#{r.plate}</span>
                  <span style={{ flex: "1 1 150px", minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 600, fontSize: 16, color: "#101828" }}>{r.name}</span>
                    <span style={{ display: "block", fontSize: 12, color: "#475467" }}>{r.club || "-"}</span>
                  </span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {(["DNF", "DNS", "DSQ"] as ResultStatus[]).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatus(index, status, true)}
                        aria-pressed={r.status === status}
                        style={{
                          ...touchButton,
                          minHeight: 44,
                          padding: "0 10px",
                          fontSize: 13,
                          background: r.status === status ? "#d92d20" : "#fff",
                          color: r.status === status ? "#fff" : "#b42318",
                          border: r.status === status ? "1px solid #d92d20" : "1px solid #fda29b"
                        }}
                      >
                        {status}
                      </button>
                    ))}
                    <button type="button" aria-label="nach oben" onClick={() => moveRider(index, -1, true)} disabled={index === 0} style={{ ...touchButton, minHeight: 44, padding: 0, width: 52, fontSize: 20, opacity: index === 0 ? 0.4 : 1 }}>↑</button>
                    <button type="button" aria-label="nach unten" onClick={() => moveRider(index, 1, true)} disabled={index === selected.length - 1} style={{ ...touchButton, minHeight: 44, padding: 0, width: 52, fontSize: 20, opacity: index === selected.length - 1 ? 0.4 : 1 }}>↓</button>
                  </span>
                </div>
              ))}
            </div>

            <div style={{ position: "sticky", bottom: -24, marginTop: 14, padding: "12px 0 24px", background: "#fff", display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button type="button" onClick={() => setConfirmOpen(false)} style={{ ...touchButton, flex: "1 1 180px", minHeight: 56, fontSize: 16 }}>
                Zurück zur Erfassung
              </button>
              <button type="button" onClick={confirmResult} style={{ ...touchButton, flex: "2 1 260px", minHeight: 56, fontSize: 17, fontWeight: 800, border: "none", background: "#067647", color: "#fff" }}>
                Reihenfolge stimmt → nächster Lauf
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

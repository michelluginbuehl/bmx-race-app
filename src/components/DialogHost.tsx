import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { answerDialog, getCurrentDialog, subscribeToDialogs, type DialogRequest } from "../utils/dialogs";

// Kurz nach dem Öffnen zählt ein Tipp nicht, damit ein Doppeltipp nicht gleich den neuen Dialog beantwortet.
const TAP_GUARD_MS = 300;

function DialogView({ request }: { request: DialogRequest }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openedAtRef = useRef(0);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(request.fields.map((field) => [field.name, field.value])));
  const [missing, setMissing] = useState("");
  const hasForm = request.fields.length > 0;
  const stacked = request.options.length > 1;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    openedAtRef.current = Date.now();
    if (!dialog.open) dialog.showModal();
    // Der Fokus liegt auf dem Eingabefeld oder dem Dialog selbst, nie auf einem Knopf: Enter löst so nichts versehentlich aus.
    const input = dialog.querySelector("input");
    if (input) {
      input.focus();
      if (input.type === "text") input.select();
    } else {
      dialog.focus();
    }
    return () => dialog.close();
  }, []);

  const guarded = (action: () => void) => () => {
    if (Date.now() - openedAtRef.current >= TAP_GUARD_MS) action();
  };
  const cancel = () => answerDialog(request.id, null);
  const choose = (value: string) => {
    const emptyField = request.fields.find((field) => !String(values[field.name] || "").trim());
    if (emptyField) {
      setMissing(emptyField.label);
      return;
    }
    answerDialog(request.id, { value, fields: values });
  };

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      className="bmx-dialog"
      aria-labelledby="bmx-dialog-title"
      aria-describedby={request.message ? "bmx-dialog-message" : undefined}
      onCancel={(event) => { event.preventDefault(); cancel(); }}
      onClose={(event) => { if (!event.currentTarget.open) cancel(); }}
    >
      <form
        noValidate
        className="bmx-dialog-panel"
        onSubmit={(event) => { event.preventDefault(); if (hasForm) guarded(() => choose(request.options[0].value))(); }}
      >
        <div className="bmx-dialog-body">
          <h2 id="bmx-dialog-title">{request.title}</h2>
          {request.message && <div id="bmx-dialog-message" className="bmx-dialog-message">{request.message}</div>}
          {request.fields.map((field) => (
            <label key={field.name} className="bmx-dialog-field">
              {field.label}
              <input
                type={field.type || "text"}
                inputMode={field.type === "number" ? "numeric" : undefined}
                min={field.min}
                max={field.max}
                value={values[field.name]}
                onChange={(event) => {
                  const { value } = event.target;
                  setMissing("");
                  setValues((prev) => ({ ...prev, [field.name]: value }));
                }}
              />
            </label>
          ))}
          {missing && <div role="alert" className="bmx-dialog-missing">Bitte «{missing}» ausfüllen.</div>}
        </div>
        <div className={`bmx-dialog-actions${stacked ? " is-stacked" : ""}`}>
          {request.options.map((option) => (
            <button
              key={option.value}
              type={hasForm ? "submit" : "button"}
              className={`is-${option.tone || "primary"}`}
              onClick={hasForm ? undefined : guarded(() => choose(option.value))}
            >
              {option.label}
              {option.description && <small>{option.description}</small>}
            </button>
          ))}
          {request.cancelLabel && <button type="button" className="is-neutral" onClick={guarded(cancel)}>{request.cancelLabel}</button>}
        </div>
      </form>
    </dialog>
  );
}

export default function DialogHost() {
  const request = useSyncExternalStore(subscribeToDialogs, getCurrentDialog);
  return request ? <DialogView key={request.id} request={request} /> : null;
}

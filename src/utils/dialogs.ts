// Eigene Dialoge statt window.alert / confirm / prompt. Angezeigt werden sie von components/DialogHost.tsx.
// Weitere Dialoge warten in der Reihe, bis der vorherige beantwortet ist.
export type DialogTone = "primary" | "danger" | "neutral";
export type DialogOption = { value: string; label: string; description?: string; tone?: DialogTone };
export type DialogField = { name: string; label: string; value: string; type?: "text" | "number" | "date"; min?: number; max?: number };

type DialogContent = { title: string; message?: string };
export type DialogRequest = DialogContent & {
  id: number;
  options: DialogOption[];
  fields: DialogField[];
  // Fehlt der Text, hat der Dialog keinen Abbrechen-Knopf.
  cancelLabel?: string;
};
export type DialogAnswer = { value: string; fields: Record<string, string> } | null;

let queue: { request: DialogRequest; resolve: (answer: DialogAnswer) => void }[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const subscribeToDialogs = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const getCurrentDialog = (): DialogRequest | null => queue[0]?.request || null;
export const isDialogOpen = () => queue.length > 0;

// Die ID verhindert, dass ein Doppeltipp auch noch den nächsten Dialog beantwortet.
export const answerDialog = (id: number, answer: DialogAnswer) => {
  if (queue[0]?.request.id !== id) return;
  const [current, ...rest] = queue;
  queue = rest;
  notify();
  current.resolve(answer);
};

const openDialog = (request: Omit<DialogRequest, "id">) =>
  new Promise<DialogAnswer>((resolve) => {
    queue = [...queue, { request: { ...request, id: nextId++ }, resolve }];
    notify();
  });

export const showMessage = async (message?: string, title = "Hinweis") => {
  await openDialog({ title, message: message || "Unbekannter Fehler", options: [{ value: "ok", label: "Verstanden" }], fields: [] });
};

export const showError = (message?: string) => showMessage(message, "Das hat nicht geklappt");

export const askConfirm = async ({ title, message, confirmLabel, cancelLabel = "Abbrechen", danger = false }: DialogContent & {
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}) =>
  (await openDialog({ title, message, options: [{ value: "confirm", label: confirmLabel, tone: danger ? "danger" : "primary" }], fields: [], cancelLabel })) !== null;

export const askChoice = async ({ title, message, options, cancelLabel = "Abbrechen" }: DialogContent & { options: DialogOption[]; cancelLabel?: string }) =>
  (await openDialog({ title, message, options, fields: [], cancelLabel }))?.value ?? null;

export const askFields = async ({ title, message, fields, confirmLabel, cancelLabel = "Abbrechen" }: DialogContent & {
  fields: DialogField[];
  confirmLabel: string;
  cancelLabel?: string;
}) =>
  (await openDialog({ title, message, options: [{ value: "confirm", label: confirmLabel }], fields, cancelLabel }))?.fields ?? null;

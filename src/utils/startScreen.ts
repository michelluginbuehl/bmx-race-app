// Beim Aufrufen der Seite erscheint immer zuerst die Auswahl Testumgebung / Richtige Version.
// Ausnahmen: Wechsel über die Auswahl der anderen Version und das automatische Neuladen nach einem Datenimport.
const ENTER_HASH = "#enter";
const SKIP_ONCE_KEY = "bmx_skip_start_screen_once";

export const environmentEntryUrl = (baseUrl: string) => `${baseUrl}/${ENTER_HASH}`;

export const shouldSkipStartScreen = () => {
  if (typeof window === "undefined") return false;
  if (window.location.hash.toLowerCase() === ENTER_HASH) return true;
  try {
    return window.sessionStorage.getItem(SKIP_ONCE_KEY) === "1";
  } catch {
    return false;
  }
};

export const clearStartScreenSkip = () => {
  try {
    window.sessionStorage.removeItem(SKIP_ONCE_KEY);
  } catch {
    // Ignorieren.
  }
  if (window.location.hash.toLowerCase() === ENTER_HASH) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
};

export const reloadWithoutStartScreen = () => {
  try {
    window.sessionStorage.setItem(SKIP_ONCE_KEY, "1");
  } catch {
    // Dann erscheint nach dem Neuladen die Auswahl.
  }
  window.location.reload();
};

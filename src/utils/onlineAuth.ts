import { IS_TEST_ENVIRONMENT } from "../config/environment";
import { firebaseOnlineStorageConfig } from "../config/firebaseConfig";

export type FirebaseAuthSession = {
  email: string;
  localId: string;
  idToken: string;
  refreshToken: string;
  expiresAt: string;
  signedInAt: string;
};

const AUTH_STORAGE_KEY = IS_TEST_ENVIRONMENT ? "bmx_firebase_auth_session_test_v1" : "bmx_firebase_auth_session_v1";
const SIGNED_OUT_KEY = `${AUTH_STORAGE_KEY}_signed_out`;
const SESSION_COOKIE_URL = "/api/session";
const SESSION_COOKIE_TIMEOUT_MS = 5000;
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

// Firebase hat die gespeicherte Anmeldung endgültig abgelehnt. Netz- und Serverfehler gehören nicht dazu.
export class FirebaseSessionRejectedError extends Error {}

const REJECTED_SESSION_CODES = [
  "TOKEN_EXPIRED",
  "INVALID_REFRESH_TOKEN",
  "MISSING_REFRESH_TOKEN",
  "USER_DISABLED",
  "USER_NOT_FOUND",
  "PROJECT_NUMBER_MISMATCH",
];

const requestSessionCookie = async (init: RequestInit = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SESSION_COOKIE_TIMEOUT_MS);
  try {
    const response = await fetch(SESSION_COOKIE_URL, { credentials: "same-origin", cache: "no-store", ...init, signal: controller.signal });
    return response.ok ? await response.json() : null;
  } catch {
    // Das Cookie ist nur die Zweitablage. Ohne Netz oder Server gilt weiterhin LocalStorage.
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const saveSessionCookie = ({ email, localId, refreshToken }: FirebaseAuthSession) =>
  requestSessionCookie({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, localId, refreshToken }),
  });

const deleteSessionCookie = async () => {
  const result = await requestSessionCookie({ method: "DELETE" });
  if (!result?.ok) return;
  try {
    window.localStorage.removeItem(SIGNED_OUT_KEY);
  } catch {
    // Ignorieren.
  }
};

const persistSession = (session: FirebaseAuthSession) => {
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    window.localStorage.removeItem(SIGNED_OUT_KEY);
  } catch {
    // Falls LocalStorage nicht verfügbar ist, bleibt nur das Cookie.
  }
  void saveSessionCookie(session);
};

const readSessionFromCookie = async (): Promise<FirebaseAuthSession | null> => {
  try {
    if (window.localStorage.getItem(SIGNED_OUT_KEY)) {
      // Beim Abmelden war kein Netz da: Cookie jetzt löschen statt wieder anmelden.
      await deleteSessionCookie();
      return null;
    }
  } catch {
    // Ohne LocalStorage gibt es keine Abmelde-Markierung.
  }
  const stored = (await requestSessionCookie())?.session;
  if (!stored?.refreshToken) return null;
  return {
    email: String(stored.email || ""),
    localId: String(stored.localId || ""),
    idToken: "",
    refreshToken: String(stored.refreshToken),
    expiresAt: new Date(0).toISOString(),
    signedInAt: new Date().toISOString(),
  };
};

const readRawStoredSession = (): FirebaseAuthSession | null => {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.idToken || !parsed?.refreshToken || !parsed?.expiresAt) return null;
    return {
      email: String(parsed.email || ""),
      localId: String(parsed.localId || ""),
      idToken: String(parsed.idToken || ""),
      refreshToken: String(parsed.refreshToken || ""),
      expiresAt: String(parsed.expiresAt || ""),
      signedInAt: String(parsed.signedInAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
};

export const getStoredFirebaseAuthSession = () => readRawStoredSession();

const getApiKey = () => String(firebaseOnlineStorageConfig.apiKey || "").trim();

const assertAuthConfigured = () => {
  if (!getApiKey()) {
    throw new Error("Firebase API Key fehlt. Bitte Vercel Environment Variables prüfen.");
  }
};

const parseFirebaseAuthError = async (response: Response) => {
  try {
    const json = await response.json();
    const code = String(json?.error?.message || response.statusText || "AUTH_ERROR");
    const messages: Record<string, string> = {
      EMAIL_NOT_FOUND: "Diese E-Mail ist in Firebase Authentication nicht angelegt.",
      INVALID_PASSWORD: "Passwort ist falsch.",
      INVALID_LOGIN_CREDENTIALS: "E-Mail oder Passwort ist falsch.",
      USER_DISABLED: "Dieses Firebase-Benutzerkonto ist deaktiviert.",
      OPERATION_NOT_ALLOWED: "E-Mail/Passwort-Login ist in Firebase Authentication noch nicht aktiviert.",
      TOO_MANY_ATTEMPTS_TRY_LATER: "Zu viele Login-Versuche. Bitte später erneut versuchen.",
      INVALID_REFRESH_TOKEN: "Die gespeicherte Anmeldung ist abgelaufen. Bitte erneut anmelden.",
      TOKEN_EXPIRED: "Die Anmeldung ist abgelaufen. Bitte erneut anmelden.",
    };
    return messages[code] || code;
  } catch {
    return response.statusText || "Firebase Login fehlgeschlagen.";
  }
};

const buildSessionFromSignIn = (json: any): FirebaseAuthSession => {
  const expiresInSeconds = Math.max(60, Number(json?.expiresIn || 3600));
  return {
    email: String(json?.email || ""),
    localId: String(json?.localId || json?.user_id || ""),
    idToken: String(json?.idToken || json?.id_token || ""),
    refreshToken: String(json?.refreshToken || json?.refresh_token || ""),
    expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    signedInAt: new Date().toISOString(),
  };
};

export const signInWithFirebaseEmailPassword = async (email: string, password: string) => {
  assertAuthConfigured();
  const cleanEmail = String(email || "").trim();
  const cleanPassword = String(password || "");
  if (!cleanEmail || !cleanPassword) throw new Error("Bitte E-Mail und Passwort eingeben.");

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(getApiKey())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, password: cleanPassword, returnSecureToken: true }),
    },
  );

  if (!response.ok) throw new Error(await parseFirebaseAuthError(response));
  const session = buildSessionFromSignIn(await response.json());
  if (!session.idToken || !session.refreshToken) throw new Error("Firebase Login hat kein gültiges Token zurückgegeben.");
  persistSession(session);
  return session;
};

export const refreshFirebaseAuthSession = async (session: FirebaseAuthSession) => {
  assertAuthConfigured();
  const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(getApiKey())}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refreshToken }).toString(),
  });

  if (!response.ok) {
    const code = String((await response.clone().json().catch(() => null))?.error?.message || "");
    const message = await parseFirebaseAuthError(response);
    if (REJECTED_SESSION_CODES.some((rejected) => code.startsWith(rejected))) throw new FirebaseSessionRejectedError(message);
    throw new Error(message);
  }
  const json = await response.json();
  const expiresInSeconds = Math.max(60, Number(json?.expires_in || 3600));
  const refreshed: FirebaseAuthSession = {
    email: session.email,
    localId: String(json?.user_id || session.localId || ""),
    idToken: String(json?.id_token || ""),
    refreshToken: String(json?.refresh_token || session.refreshToken || ""),
    expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    signedInAt: session.signedInAt || new Date().toISOString(),
  };
  if (!refreshed.idToken || !refreshed.refreshToken) throw new Error("Firebase Anmeldung konnte nicht erneuert werden.");
  persistSession(refreshed);
  return refreshed;
};

export const getValidFirebaseAuthSession = async () => {
  const session = readRawStoredSession() || (await readSessionFromCookie());
  if (!session) return null;
  const expiresAtMs = new Date(session.expiresAt).getTime();
  if (Number.isFinite(expiresAtMs) && expiresAtMs - Date.now() > REFRESH_MARGIN_MS) {
    void saveSessionCookie(session); // Laufzeit des Cookies bei jedem Besuch verlängern.
    return session;
  }

  try {
    return await refreshFirebaseAuthSession(session);
  } catch (error) {
    if (error instanceof FirebaseSessionRejectedError) {
      signOutFirebaseAuth();
      return null;
    }
    // Kein Netz oder Firebase gestört: angemeldet bleiben. Vor der nächsten Online-Aktion wird erneut erneuert.
    return session.idToken ? session : null;
  }
};

export const signOutFirebaseAuth = () => {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.localStorage.setItem(SIGNED_OUT_KEY, "1");
  } catch {
    // Ignorieren.
  }
  void deleteSessionCookie();
};

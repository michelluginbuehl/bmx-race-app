import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "../api/session.js";

const KEY = "bmx_firebase_auth_session_v1";
const DAY = 24 * 60 * 60 * 1000;
let values: Record<string, any>;
let cookie: string;
let online: boolean;
let firebaseReply: () => Response;

const oldSession = () => JSON.stringify({
  email: "race@example.com", localId: "owner-1", idToken: "old", refreshToken: "refresh-1",
  expiresAt: new Date(Date.now() - 30 * DAY).toISOString(), signedInAt: new Date(Date.now() - 30 * DAY).toISOString(),
});
const refreshed = () => Response.json({ id_token: "new", refresh_token: "refresh-1", user_id: "owner-1", expires_in: "3600" });
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  vi.stubEnv("VITE_APP_ENVIRONMENT", "production");
  values = {};
  cookie = "";
  online = true;
  firebaseReply = refreshed;
  Object.defineProperties(values, {
    getItem: { value: (key: string) => values[key] ?? null },
    setItem: { value: (key: string, value: string) => { values[key] = value; } },
    removeItem: { value: (key: string) => { delete values[key]; } },
  });
  vi.stubGlobal("window", { localStorage: values });
  vi.doMock("../src/config/firebaseConfig", () => ({ firebaseOnlineStorageConfig: { enabled: true, apiKey: "test-key" } }));
  // Browser mit Cookie-Speicher, der die echte Vercel Function aufruft.
  vi.stubGlobal("fetch", async (url: string, init: any = {}) => {
    if (!online) throw new TypeError("Failed to fetch");
    if (!url.startsWith("/api/session")) return firebaseReply();
    const handler: any = { GET, POST, DELETE }[(init.method || "GET") as "GET"];
    const request = new Request(`https://app.test${url}`, { method: init.method, body: init.body, headers: { ...init.headers, cookie } });
    const response: Response = await handler(request);
    const set = response.headers.get("set-cookie");
    if (set) cookie = /Max-Age=0;/.test(set) ? "" : set.split(";")[0];
    return response;
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

describe("stay signed in", () => {
  it("renews a login that is 30 days old", async () => {
    values[KEY] = oldSession();
    const auth = await import("../src/utils/onlineAuth");
    expect((await auth.getValidFirebaseAuthSession())?.idToken).toBe("new");
  });

  it("keeps the login without network and on server errors", async () => {
    values[KEY] = oldSession();
    const auth = await import("../src/utils/onlineAuth");
    online = false;
    expect((await auth.getValidFirebaseAuthSession())?.localId).toBe("owner-1");
    online = true;
    firebaseReply = () => new Response("down", { status: 503 });
    expect((await auth.getValidFirebaseAuthSession())?.localId).toBe("owner-1");
    expect(values[KEY]).toBeTruthy();
  });

  it("signs out when Firebase rejects the login", async () => {
    values[KEY] = oldSession();
    firebaseReply = () => Response.json({ error: { message: "USER_DISABLED" } }, { status: 400 });
    const auth = await import("../src/utils/onlineAuth");
    expect(await auth.getValidFirebaseAuthSession()).toBeNull();
    expect(values[KEY]).toBeUndefined();
  });

  it("restores the login from the cookie after the browser cleared localStorage", async () => {
    values[KEY] = oldSession();
    const auth = await import("../src/utils/onlineAuth");
    await auth.getValidFirebaseAuthSession();
    await flush();
    delete values[KEY];
    const restored = await auth.getValidFirebaseAuthSession();
    expect(restored).toMatchObject({ idToken: "new", email: "race@example.com" });
    expect(values[KEY]).toBeTruthy();
  });

  it("stays signed out even when the sign-out happened offline", async () => {
    values[KEY] = oldSession();
    const auth = await import("../src/utils/onlineAuth");
    await auth.getValidFirebaseAuthSession();
    await flush();
    online = false;
    auth.signOutFirebaseAuth();
    await flush();
    online = true;
    expect(cookie).not.toBe("");
    expect(await auth.getValidFirebaseAuthSession()).toBeNull();
    expect(cookie).toBe("");
  });

  it("does not list the login as app data, so loading data cannot delete it", async () => {
    values[KEY] = oldSession();
    values.bmx_event = "1";
    const { appStorage } = await import("../src/utils/storage");
    expect(appStorage.keys()).toEqual(["bmx_event"]);
  });
});

describe("session cookie", () => {
  it("is protected and lasts at least 30 days", async () => {
    const response = await POST(new Request("https://app.test/api/session", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshToken: "r" }),
    }));
    const set = response.headers.get("set-cookie") || "";
    expect(set).toMatch(/HttpOnly; Secure; SameSite=Strict/);
    expect(Number(/Max-Age=(\d+)/.exec(set)?.[1])).toBeGreaterThanOrEqual(30 * 24 * 60 * 60);
  });

  it("refuses requests from other sites", () => {
    expect(GET(new Request("https://app.test/api/session", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applySaveStateRetention, getSaveStateFingerprint, mergeEventFromBackup } from '../src/utils/saveStates';

const payload = (name: string) => ({ managedEvents: [{ id: 'a', name }], riders: [{ id: 'r1', eventId: 'a' }], appData: [{ key: 'bmx_event_a_x', value: name }] });

describe('Online-Speicherstände', () => {
  let docs: Map<string, any>;
  let version: number;
  let failOn: (method: string, path: string) => boolean;
  let beforeIndexWrite: (() => void) | undefined;

  const pathOf = (url: string) => decodeURIComponent(new URL(url).pathname.split('/documents/')[1]);
  const base = 'bmxRaceTest/mainAppState';
  const reply = (status: number, body: any = {}) => ({ ok: status < 400, status, statusText: String(status), json: async () => body });

  beforeEach(() => {
    docs = new Map();
    version = 0;
    failOn = () => false;
    beforeIndexWrite = undefined;
    vi.stubEnv('VITE_APP_ENVIRONMENT', 'test');
    vi.doMock('../src/config/firebaseConfig', () => ({ firebaseOnlineStorageConfig: { enabled: true, projectId: 'demo', apiKey: 'k', collectionPath: 'bmxRaceTest', documentId: 'mainAppState', databaseId: 'default' } }));
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
      const path = pathOf(url);
      if (failOn(init.method, path)) throw new TypeError('offline');
      if (init.method === 'DELETE') { docs.delete(path); return reply(200); }
      if (init.method === 'GET') return docs.has(path) ? reply(200, docs.get(path)) : reply(404);
      if (path.endsWith('onlineBackupIndex/current') && beforeIndexWrite) { const run = beforeIndexWrite; beforeIndexWrite = undefined; run(); }
      const params = new URL(url).searchParams;
      const expected = params.get('currentDocument.updateTime');
      if (expected && docs.get(path)?.updateTime !== expected) return reply(400, { error: { message: 'FAILED_PRECONDITION' } });
      if (params.get('currentDocument.exists') === 'false' && docs.has(path)) return reply(409, { error: { message: 'ALREADY_EXISTS' } });
      docs.set(path, { ...JSON.parse(init.body), updateTime: `t${++version}` });
      return reply(200, docs.get(path));
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.doUnmock('../src/config/firebaseConfig'); vi.resetModules(); });
  const load = () => import('../src/utils/onlineStorage');

  it('speichert Rennen, Datum und Bemerkungen und lädt denselben Inhalt', async () => {
    const storage = await load();
    const saved = await storage.createOnlineBackup(payload('Cup'), { kind: 'manual', eventId: 'a', eventName: 'Cup · 2026', raceName: 'Race 2', raceDate: '2026-12-24', note: 'nach Moto 2' });
    expect(saved.ok).toBe(true);
    const { backups } = await storage.listOnlineBackups();
    expect(backups[0]).toMatchObject({ kind: 'manual', eventId: 'a', label: 'Cup · 2026 · Race 2', raceDate: '2026-12-24', note: 'nach Moto 2' });
    expect((await storage.loadOnlineBackup(backups[0].id)).data).toEqual(payload('Cup'));
  });

  it('lässt den bisherigen Online-Stand ladbar, wenn die Verbindung beim Speichern abbricht', async () => {
    const storage = await load();
    await storage.saveOnlineAppState(payload('alt'));
    failOn = (method, path) => method === 'PATCH' && path === base;
    expect((await storage.saveOnlineAppState(payload('neu'))).ok).toBe(false);
    failOn = () => false;
    expect((await storage.loadOnlineAppState()).data).toEqual(payload('alt'));
    await storage.saveOnlineAppState(payload('neu'));
    expect((await storage.loadOnlineAppState()).data).toEqual(payload('neu'));
  });

  it('lädt Stände aus dem bisherigen Format und räumt sie beim nächsten Speichern auf', async () => {
    const storage = await load();
    docs.set(base, { fields: { chunkCount: { integerValue: '1' }, writeId: { stringValue: 'w' } } });
    docs.set(`${base}/chunks/chunk_0000`, { fields: { writeId: { stringValue: 'w' }, payloadChunk: { stringValue: JSON.stringify(payload('alt')) } } });
    expect((await storage.loadOnlineAppState()).data).toEqual(payload('alt'));
    await storage.saveOnlineAppState(payload('neu'));
    expect(docs.has(`${base}/chunks/chunk_0000`)).toBe(false);
  });

  it('verliert keinen Eintrag, wenn ein anderes Gerät gleichzeitig speichert', async () => {
    const storage = await load();
    await storage.createOnlineBackup(payload('A'), { kind: 'manual', note: 'eins' });
    beforeIndexWrite = () => {
      const path = `${base}/onlineBackupIndex/current`;
      const items = JSON.parse(docs.get(path).fields.itemsJson.stringValue);
      docs.set(path, { updateTime: 'anderes-geraet', fields: { itemsJson: { stringValue: JSON.stringify([...items, { id: 'fremd', createdAt: '2026-01-01T00:00:00Z', label: 'Fremd' }]) } } });
    };
    await storage.createOnlineBackup(payload('B'), { kind: 'manual', note: 'zwei' });
    const { backups } = await storage.listOnlineBackups();
    expect(backups.map((item) => item.note || item.label).sort()).toEqual(['Fremd', 'eins', 'zwei']);
  });

  it('überschreibt eine beschädigte Liste nicht', async () => {
    const storage = await load();
    const path = `${base}/onlineBackupIndex/current`;
    docs.set(path, { updateTime: 't', fields: { itemsJson: { stringValue: '{kaputt' } } });
    expect((await storage.createOnlineBackup(payload('A'), { kind: 'manual' })).ok).toBe(false);
    expect(docs.get(path).fields.itemsJson.stringValue).toBe('{kaputt');
  });

  it('löscht einen Speicherstand samt Daten', async () => {
    const storage = await load();
    const { backupId } = await storage.createOnlineBackup(payload('A'), { kind: 'manual' });
    expect((await storage.deleteOnlineBackup(String(backupId))).backups).toEqual([]);
    expect([...docs.keys()].filter((path) => path.includes('onlineBackups/'))).toEqual([]);
  });
});

it('entfernt nur die ältesten automatischen Stände, nie manuelle', () => {
  const items = Array.from({ length: 30 }, (_, index) => ({ id: String(index), createdAt: new Date(index * 1000).toISOString(), kind: index < 15 ? 'manual' as const : 'auto' as const }));
  const { kept, removed } = applySaveStateRetention(items);
  expect(kept.filter((item) => item.kind === 'manual')).toHaveLength(15);
  expect(removed.map((item) => item.id).sort()).toEqual(['15', '16', '17', '18', '19']);
});

it('erkennt Resultatänderungen, aber nicht das Speichern selbst', () => {
  const backup = payload('A');
  const print = getSaveStateFingerprint(backup);
  expect(getSaveStateFingerprint({ ...backup, appData: [{ key: 'bmx_event_a_bmx_last_save_at', value: 'x' }, ...backup.appData] })).toBe(print);
  expect(getSaveStateFingerprint(payload('B'))).not.toBe(print);
});

it('lädt nur das gewählte Rennen und lässt andere unverändert', () => {
  const make = (tag: string) => ({
    managedEvents: [{ id: 'a', tag }, { id: 'b', tag }, { id: 'legacy', tag }],
    riders: [{ id: `a-${tag}`, eventId: 'a' }, { id: `b-${tag}`, eventId: 'b' }, { id: `l-${tag}` }],
    appData: [{ key: 'bmx_event_a_x', value: tag }, { key: 'bmx_event_b_x', value: tag }, { key: 'bmx_x', value: tag }],
  });
  const tags = (result: any) => Object.fromEntries(result.appData.map((row: any) => [row.key, row.value]));
  const one = mergeEventFromBackup(make('neu'), make('alt'), 'a');
  expect(tags(one)).toEqual({ bmx_event_a_x: 'alt', bmx_event_b_x: 'neu', bmx_x: 'neu' });
  expect(one.riders.map((rider: any) => rider.id).sort()).toEqual(['a-alt', 'b-neu', 'l-neu']);
  expect(tags(mergeEventFromBackup(make('neu'), make('alt'), 'legacy'))).toEqual({ bmx_event_a_x: 'neu', bmx_event_b_x: 'neu', bmx_x: 'alt' });
  expect(() => mergeEventFromBackup(make('neu'), make('alt'), 'fehlt')).toThrow();
});

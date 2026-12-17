import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
import { ApiReports, boardReader, rowsOfFeatures } from '../lib/reader.ts';
import type { Group } from '../lib/event-reports.ts';
import type { ServerHost } from '../lib/server.ts';
import datasync from './fixtures/real-structure-datasync.feature.json';
const structure = datasync as unknown as { id: string; properties: Record<string, unknown>; geometry: unknown };
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function serverWith(handler: (url: string) => Response | Promise<Response>) {
    const fetch = vi.fn((input: string) => Promise.resolve(handler(input)));
    const host: ServerHost = { origin: () => 'https://cot.test/', token: () => 'tok', fetch };
    return { host, fetch };
}
describe('rowsOfFeatures', () => {
    it('reads the WASP reports of the features of a Data Sync and tags them with it', () => {
        const rows = rowsOfFeatures('aaaa', [structure, { id: 'plain', properties: { callsign: 'x' } }, { properties: {} } as never]);
        expect(rows).toHaveLength(1);
        expect(rows[0].id).toBe(structure.id);
        expect(rows[0].mission).toBe('aaaa');
        expect(rows[0].wasp.kind).toBe('structure');
    });
});
describe('ApiReports', () => {
    it('reads a Data Sync with the token of the user, and tags and parses its reports', async () => {
        const { host, fetch } = serverWith(() => json({ type: 'FeatureCollection', features: [structure], invalid: [] }));
        const group = await new ApiReports(host).read(A);
        expect(fetch).toHaveBeenCalledWith('https://cot.test/api/marti/missions/aaaa/cot', { headers: { Authorization: 'Bearer tok', Accept: 'application/json' } });
        expect(group).toMatchObject({ guid: 'aaaa', name: 'NEL-USAR-1', state: 'ok' });
        expect(group.rows.map((r) => r.id)).toEqual([structure.id]);
    });
    it('reads a Data Sync once for any number of askers at the same time, and again only when the answer is old', async () => {
        let now = 0;
        const { host, fetch } = serverWith(() => json({ features: [] }));
        const api = new ApiReports(host, () => now);
        await Promise.all([api.read(A), api.read(A), api.read(B)]);
        expect(fetch).toHaveBeenCalledTimes(2);
        now = 10_000;
        await api.read(A);
        expect(fetch).toHaveBeenCalledTimes(2);
        now = 40_000;
        await api.read(A);
        expect(fetch).toHaveBeenCalledTimes(3);
        await api.read(A, 0);
        expect(fetch).toHaveBeenCalledTimes(4);
    });
    it('says hidden, not empty, for a Data Sync the user may not read or that is gone', async () => {
        for (const status of [401, 403, 404]) {
            const { host } = serverWith(() => json({ status, message: 'no' }, status));
            expect(await new ApiReports(host).read(A)).toMatchObject({ state: 'hidden', rows: [] });
        }
    });
    it('says error for a server or network failure, and for a user who is not signed in', async () => {
        expect(await new ApiReports(serverWith(() => json({}, 500)).host).read(A)).toMatchObject({ state: 'error', message: 'The server answered 500' });
        expect(await new ApiReports(serverWith(() => { throw new Error('offline'); }).host).read(A)).toMatchObject({ state: 'error', message: 'offline' });
        const { host } = serverWith(() => json({}));
        host.token = () => undefined;
        expect(await new ApiReports(host).read(A)).toMatchObject({ state: 'error' });
    });
    it('keeps the name the Event gives the Data Sync when it serves the answer from its memory', async () => {
        const api = new ApiReports(serverWith(() => json({ features: [] })).host);
        await api.read(A);
        expect((await api.read({ guid: 'aaaa', name: 'Renamed' })).name).toBe('Renamed');
    });
});
describe('boardReader', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    it('tells the Data Syncs are loading, then what was read, and reads again on the timer until stopped', async () => {
        let n = 0;
        const { host, fetch } = serverWith(() => json({ features: n++ === 0 ? [] : [structure] }));
        const seen: Group[][] = [];
        const stop = boardReader(new ApiReports(host), 60_000).watch([A, B], (g) => seen.push(g));
        expect(seen[0].map((g) => g.state)).toEqual(['loading', 'loading']);
        await vi.advanceTimersByTimeAsync(0);
        const last = seen[seen.length - 1];
        expect(last.map((g) => g.state)).toEqual(['ok', 'ok']);
        expect(last.map((g) => g.guid)).toEqual(['aaaa', 'bbbb']);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(fetch).toHaveBeenCalledTimes(4);
        stop();
        const count = seen.length;
        await vi.advanceTimersByTimeAsync(120_000);
        expect(seen).toHaveLength(count);
        expect(fetch).toHaveBeenCalledTimes(4);
    });
    it('shares one read between two Events that hold the same Data Sync', async () => {
        const { host, fetch } = serverWith(() => json({ features: [] }));
        const reader = boardReader(new ApiReports(host));
        const stops = [reader.watch([A], () => undefined), reader.watch([A, B], () => undefined)];
        await vi.advanceTimersByTimeAsync(0);
        expect(fetch).toHaveBeenCalledTimes(2);
        stops.forEach((s) => s());
    });
});

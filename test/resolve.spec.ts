import { describe, expect, it, vi } from 'vitest';
import { changeFeature, resolveChange } from '../lib/edit.ts';
import { resolveRequestOverApi } from '../lib/resolve-remote.ts';
import { ApiReports, boardReader, rowsOfFeatures } from '../lib/reader.ts';
import type { ServerHost } from '../lib/server.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const feature = () => ({
    id: 'u1', path: '/', geometry: { type: 'Point', coordinates: [173.2, -41.2] },
    properties: {
        callsign: 'NDS.FNZ.022', time: '2026-01-01T00:00:00.000Z',
        extensions: { wasp: { _attributes: { version: '3' }, structure: {
            _attributes: { uid: 'u1', callsign: 'NDS.FNZ.022', damageLevel: 'NONE', lastUpdateMillis: '1' },
            requests: { request: [
                { _attributes: { uid: 'r1', requestNeed: 'Water', notes: 'For 12', requestTime: '1000', resolvedTime: '0', team: '' } },
                { _attributes: { uid: 'r2', requestNeed: 'Lift', notes: '', requestTime: '2000', resolvedTime: '3000', team: 'FENZ' } },
            ] },
            victims: { victim: [{ _attributes: { uid: 'v1', victimState: 'CONFIRMED', lastUpdateMillis: '1' }, requests: { request: { _attributes: { uid: 'r3', requestNeed: 'Medic', requestTime: '1500', resolvedTime: '0', team: '' } } } }] },
        } } },
    },
});
const api = { profile: { get: async () => 'CHRIS' } } as unknown as PluginAPI;
// The wire form is read and written by path in these tests
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>;
describe('resolving a request on a copy of a marker', () => {
    it('sets the time and the resolver on the request, and the update on the report, and leaves the marker as it was', () => {
        const original = feature();
        const changed = changeFeature(original, resolveChange('r1'), 'CHRIS', 5000);
        const structure = (changed.properties as Rec).extensions.wasp.structure;
        expect(structure.requests.request[0]._attributes).toMatchObject({ uid: 'r1', resolvedTime: '5000', team: 'CHRIS' });
        expect(structure._attributes).toMatchObject({ lastUpdateMillis: '5000', lastUpdateCallsign: 'CHRIS' });
        expect(changed.properties.time).toBe(new Date(5000).toISOString());
        expect(changed).toMatchObject({ id: 'u1', path: '/', geometry: { type: 'Point' } });
        expect(JSON.stringify(original)).toBe(JSON.stringify(feature()));
    });
    it('resolves a request of a victim, and marks the victim as updated too', () => {
        const changed = changeFeature(feature(), resolveChange('r3'), 'CHRIS', 5000);
        const victim = (changed.properties as Rec).extensions.wasp.structure.victims.victim[0];
        expect(victim.requests.request._attributes).toMatchObject({ resolvedTime: '5000', team: 'CHRIS' });
        expect(victim._attributes).toMatchObject({ lastUpdateMillis: '5000', lastUpdateCallsign: 'CHRIS' });
    });
    it('refuses a request that is resolved or gone, and a marker that has no WASP report', () => {
        expect(() => changeFeature(feature(), resolveChange('r2'), 'CHRIS')).toThrow('This request is already resolved');
        expect(() => changeFeature(feature(), resolveChange('nope'), 'CHRIS')).toThrow('This request is no longer on the marker');
        expect(() => changeFeature({ id: 'x', path: '/', geometry: {}, properties: { callsign: 'x' } }, resolveChange('r1'), 'CHRIS')).toThrow('This marker has no WASP report');
    });
});
describe('resolving a request over the API', () => {
    const rows = () => rowsOfFeatures('aaaa', [feature() as never]);
    const host = (fetch: ServerHost['fetch'], token = 'tok'): ServerHost => ({ origin: () => 'https://cot.test/', token: () => token, fetch });
    it('keeps the feature as the server sent it on the rows it reads', () => {
        expect(rows()[0].source).toMatchObject({ path: '/', geometry: { type: 'Point' } });
    });
    it('sends the changed feature to its Data Sync with the token of the user', async () => {
        const fetch = vi.fn(async () => new Response('{"status":200}'));
        await resolveRequestOverApi(api, host(fetch), 'aaaa', rows()[0], 'r1');
        const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe('https://cot.test/api/marti/missions/aaaa/cot');
        expect(init.method).toBe('PUT');
        expect(init.headers).toMatchObject({ Authorization: 'Bearer tok', 'Content-Type': 'application/json' });
        const body = JSON.parse(String(init.body)) as { features: Rec[] };
        expect(body.features).toHaveLength(1);
        expect(body.features[0]).toMatchObject({ id: 'u1', type: 'Feature', path: '/', geometry: { type: 'Point' } });
        const structure = body.features[0].properties.extensions.wasp.structure;
        expect(structure.requests.request[0]._attributes.team).toBe('CHRIS');
        expect(structure.requests.request[0]._attributes.resolvedTime).not.toBe('0');
    });
    it('says why it did not work: not allowed, a message of the server, a server that is down, not signed in', async () => {
        const row = rows()[0];
        await expect(resolveRequestOverApi(api, host(async () => new Response('{}', { status: 403 })), 'aaaa', row, 'r1')).rejects.toThrow('You may not change this Data Sync');
        await expect(resolveRequestOverApi(api, host(async () => new Response('{"message":"Mission is locked"}', { status: 500 })), 'aaaa', row, 'r1')).rejects.toThrow('Mission is locked');
        await expect(resolveRequestOverApi(api, host(async () => new Response('x', { status: 502 })), 'aaaa', row, 'r1')).rejects.toThrow('The server answered 502');
        await expect(resolveRequestOverApi(api, host(async () => { throw new Error('offline'); }), 'aaaa', row, 'r1')).rejects.toThrow('The server could not be reached');
        await expect(resolveRequestOverApi(api, host(vi.fn(), ''), 'aaaa', row, 'r1')).rejects.toThrow('You are not signed in');
    });
    it('refuses a report that has no feature to change', async () => {
        const bare = { ...rows()[0] };
        delete bare.source;
        await expect(resolveRequestOverApi(api, host(vi.fn()), 'aaaa', bare, 'r1')).rejects.toThrow('This report cannot be changed from here');
    });
    it('makes every watch of the Data Sync show a read made after a change', async () => {
        let resolved = false;
        const fetch = vi.fn(async () => {
            const f = feature();
            if (resolved) (f.properties.extensions.wasp.structure.requests.request[0]._attributes as Rec).resolvedTime = '9000';
            return new Response(JSON.stringify({ features: [f] }));
        });
        const remote = new ApiReports({ origin: () => 'https://cot.test', token: () => 'tok', fetch });
        const reader = boardReader(remote, 600_000);
        const seen: number[] = [];
        const stop = reader.watch([{ guid: 'aaaa', name: 'A' }], (groups) => {
            seen.push(groups[0].rows[0]?.wasp.requests.filter((r) => !r.resolved).length ?? -1);
        });
        await vi.waitFor(() => expect(seen.at(-1)).toBe(1));
        resolved = true;
        await reader.refresh?.({ guid: 'aaaa', name: 'A' });
        await vi.waitFor(() => expect(seen.at(-1)).toBe(0));
        stop();
    });
});

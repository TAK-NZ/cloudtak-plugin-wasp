import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
const state = vi.hoisted(() => ({ canWrite: true, resolve: vi.fn() }));
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
vi.mock('../lib/edit.ts', () => ({ resolveRequest: state.resolve }));
vi.mock('../lib/host.ts', async (original) => ({ ...(await original<typeof import('../lib/host.ts')>()), canWrite: () => state.canWrite }));
import WaspEventRequests from '../lib/WaspEventRequests.vue';
import type { Group } from '../lib/event-reports.ts';
import type { Reader } from '../lib/reader.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (id: string, callsign: string, over: Partial<WaspObject>, mission: string): WaspRow => ({ id, callsign, wasp: wasp(over), mission });
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const done = new Date('2026-01-01T10:00:00Z');
const old = new Date(Date.now() - 5 * 86400_000);
const recent = new Date(Date.now() - 3600_000);
const groups = (local = true): Group[] => [
    {
        guid: 'aaaa', name: 'NEL-USAR-1', state: 'ok', local,
        rows: [
            row('s1', 'NDS.FNZ.022', { requests: [{ uid: 'r1', need: 'Request 123', notes: 'Two trapped', requested: recent }, { uid: 'r2', notes: 'hfgjb', requested: old }, { uid: 'r3', need: 'Water', resolved: done, requested: old }] }, 'aaaa'),
            row('s2', 'NDS.FNZ.010', { victims: [{ callsign: 'CV.ORG.006', requests: [{ uid: 'r4', need: 'Medic', requested: recent }] } as never] }, 'aaaa'),
        ],
    },
    { guid: 'bbbb', name: 'NEL-Welfare', state: 'ok', rows: [row('s3', 'NDS.FNZ.099', {}, 'bbbb')] },
];
const reader = (list: Group[]): Reader => ({ watch: (_m, on) => { on(list); return () => undefined; } });
const api = {} as unknown as PluginAPI;
async function section(list = groups(), missions = [A, B]) {
    const wrapper = mount(WaspEventRequests, { props: { api, reader: reader(list), event: { id: 'e1', missions } } });
    await flushPromises();
    return wrapper;
}
const buttons = (w: Awaited<ReturnType<typeof section>>, text: string) => w.findAll('button').filter((b) => b.text() === text);
beforeEach(() => {
    state.canWrite = true;
    state.resolve.mockReset();
});
describe('WaspEventRequests', () => {
    it('lists the open requests with what they ask for, the report they are on and the Data Sync, the longest waiting first', async () => {
        const w = await section();
        const text = w.text();
        expect(text).toContain('WASP Requests');
        expect(text.indexOf('hfgjb')).toBeLessThan(text.indexOf('Request 123'));
        expect(text).toContain('Two trapped');
        expect(text).toContain('NDS.FNZ.022');
        expect(text).toContain('NEL-USAR-1');
        expect(text).toContain('Medic');
        expect(text).toContain('for CV.ORG.006');
        expect(text).not.toContain('Water');
    });
    it('shows the resolved requests on request', async () => {
        const w = await section();
        await buttons(w, 'Show resolved (1)')[0].trigger('click');
        expect(w.text()).toContain('Water');
        expect(w.text()).toContain('Hide resolved');
    });
    it('opens the report of a request', async () => {
        const w = await section();
        await w.findAll('button').find((b) => b.text() === 'NDS.FNZ.010')?.trigger('click');
        expect(w.emitted('open')).toEqual([['s2']]);
    });
    it('asks before it resolves, then resolves the request on its report and says nothing more', async () => {
        const w = await section();
        await buttons(w, 'Resolve')[0].trigger('click');
        expect(w.text()).toContain('Mark this request as resolved by you?');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(state.resolve).toHaveBeenCalledWith(api, 's1', 'r2');
    });
    it('does not resolve when the user cancels', async () => {
        const w = await section();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Cancel')[0].trigger('click');
        expect(state.resolve).not.toHaveBeenCalled();
        expect(w.text()).not.toContain('Mark this request as resolved by you?');
    });
    it('shows why a request could not be resolved', async () => {
        state.resolve.mockRejectedValue(new Error('This marker is no longer on the map'));
        const w = await section();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(w.text()).toContain('This marker is no longer on the map');
    });
    it('has no Resolve button for reports that were read over the API, and says where to resolve them', async () => {
        const w = await section(groups(false));
        expect(buttons(w, 'Resolve')).toHaveLength(0);
        expect(w.text()).toContain('Requests are resolved in the app, in a Data Sync you are subscribed to.');
        expect(w.text()).toContain('Request 123');
    });
    it('has no Resolve button on a CloudTAK that cannot change markers', async () => {
        state.canWrite = false;
        expect(buttons(await section(), 'Resolve')).toHaveLength(0);
    });
    it('draws nothing when the reports have no requests', async () => {
        const w = await section([{ guid: 'aaaa', name: 'NEL-USAR-1', state: 'ok', local: true, rows: [row('s1', 'S-001', {}, 'aaaa')] }], [A]);
        expect(w.text()).toBe('');
    });
    it('says there are no open requests when all are resolved, and still lists them on request', async () => {
        const w = await section([{ guid: 'aaaa', name: 'NEL-USAR-1', state: 'ok', local: true, rows: [row('s1', 'S-001', { requests: [{ uid: 'r1', need: 'Water', resolved: done }] }, 'aaaa')] }], [A]);
        expect(w.text()).toContain('No open requests.');
        await buttons(w, 'Show resolved (1)')[0].trigger('click');
        expect(w.text()).toContain('Water');
    });
});

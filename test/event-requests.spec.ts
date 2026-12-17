import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
const state = vi.hoisted(() => ({ canWrite: true, resolve: vi.fn(), remote: vi.fn() }));
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
vi.mock('../lib/edit.ts', () => ({ resolveRequest: state.resolve }));
vi.mock('../lib/resolve-remote.ts', () => ({ resolveRequestOverApi: state.remote }));
vi.mock('../lib/host.ts', async (original) => ({ ...(await original<typeof import('../lib/host.ts')>()), canWrite: () => state.canWrite }));
import WaspEventRequests from '../lib/WaspEventRequests.vue';
import type { Group } from '../lib/event-reports.ts';
import type { Reader } from '../lib/reader.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (id: string, callsign: string, over: Partial<WaspObject>, mission: string, source?: boolean): WaspRow => ({ id, callsign, wasp: wasp(over), mission, ...(source ? { source: { path: '/', properties: {}, geometry: {} } } : {}) });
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
/** The app, which has a page for a report, and the Event Board page, which has none */
const api = { cotTabs: {}, feature: {}, router: { resolve: () => ({ matched: [1] }), hasRoute: () => true } } as unknown as PluginAPI;
const boardApi = { feature: {}, router: { resolve: () => ({ matched: [] }), hasRoute: () => false } } as unknown as PluginAPI;
async function section(list = groups(), missions = [A, B]) {
    const wrapper = mount(WaspEventRequests, { props: { api, reader: reader(list), event: { id: 'e1', missions } } });
    await flushPromises();
    return wrapper;
}
const buttons = (w: Awaited<ReturnType<typeof section>>, text: string) => w.findAll('button').filter((b) => b.text() === text);
beforeEach(() => {
    state.canWrite = true;
    state.resolve.mockReset();
    state.remote.mockReset();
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
    it('opens the report in a dialog over the Event on the Event Board page, which has no page for it', async () => {
        const w = mount(WaspEventRequests, {
            props: { api: boardApi, reader: reader(groups()), event: { id: 'e1', missions: [A, B] } },
            global: { stubs: { WaspReportDialog: { props: ['id'], template: '<div class="dialog">{{ id }}</div>' } } },
        });
        await flushPromises();
        await w.findAll('button').find((b) => b.text() === 'NDS.FNZ.010')?.trigger('click');
        expect(w.find('.dialog').text()).toBe('s2');
        expect(w.emitted('open')).toBeUndefined();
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
    it('resolves a report that was read over the API through the server, and reads the Data Sync again', async () => {
        const refresh = vi.fn(async () => undefined);
        const api2 = groups(false);
        api2[0].rows = api2[0].rows.map((r) => ({ ...r, source: { path: '/', properties: {}, geometry: {} } }));
        const w = mount(WaspEventRequests, { props: { api, reader: { ...reader(api2), refresh }, event: { id: 'e1', missions: [A, B] } } });
        await flushPromises();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(state.remote).toHaveBeenCalledTimes(1);
        expect(state.remote.mock.calls[0].slice(2, 5)).toEqual(['aaaa', expect.objectContaining({ id: 's1' }), 'r2']);
        expect(state.resolve).not.toHaveBeenCalled();
        expect(refresh).toHaveBeenCalledTimes(2);
        expect(refresh).toHaveBeenCalledWith({ guid: 'aaaa', name: 'NEL-USAR-1' });
        expect(w.text()).not.toContain('Mark this request as resolved by you?');
    });
    it('changes the copy the Data Sync has now, not the one on screen', async () => {
        const stale = groups(false);
        stale[0].rows = stale[0].rows.map((r) => ({ ...r, source: { path: '/', properties: { copy: 'on screen' }, geometry: {} } }));
        const fresh = groups(false);
        fresh[0].rows = fresh[0].rows.map((r) => ({ ...r, source: { path: '/', properties: { copy: 'fresh' }, geometry: {} } }));
        let on: ((g: Group[]) => void) | undefined;
        const live: Reader = {
            watch: (_m, cb) => { on = cb; cb(stale); return () => undefined; },
            refresh: async () => { on?.(fresh); },
        };
        const w = mount(WaspEventRequests, { props: { api, reader: live, event: { id: 'e1', missions: [A, B] } } });
        await flushPromises();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(state.remote.mock.calls[0][3].source.properties).toEqual({ copy: 'fresh' });
    });
    it('does not send anything for a request whose report is gone from the Data Sync, and the list stops showing it', async () => {
        const stale = groups(false);
        stale[0].rows = stale[0].rows.map((r) => ({ ...r, source: { path: '/', properties: {}, geometry: {} } }));
        const gone = groups(false);
        gone[0].rows = gone[0].rows.filter((r) => r.id !== 's1');
        let on: ((g: Group[]) => void) | undefined;
        const live: Reader = { watch: (_m, cb) => { on = cb; cb(stale); return () => undefined; }, refresh: async () => { on?.(gone); } };
        const w = mount(WaspEventRequests, { props: { api, reader: live, event: { id: 'e1', missions: [A, B] } } });
        await flushPromises();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(state.remote).not.toHaveBeenCalled();
        expect(w.text()).not.toContain('hfgjb');
    });
    it('shows why a report read over the API could not be resolved', async () => {
        state.remote.mockRejectedValue(new Error('You may not change this Data Sync'));
        const api2 = groups(false);
        api2[0].rows = api2[0].rows.map((r) => ({ ...r, source: { path: '/', properties: {}, geometry: {} } }));
        const w = mount(WaspEventRequests, { props: { api, reader: reader(api2), event: { id: 'e1', missions: [A, B] } } });
        await flushPromises();
        await buttons(w, 'Resolve')[0].trigger('click');
        await buttons(w, 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(w.text()).toContain('You may not change this Data Sync');
    });
    it('has no Resolve button for a report that has no feature to change and is not on this device', async () => {
        const w = await section(groups(false));
        expect(buttons(w, 'Resolve')).toHaveLength(0);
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

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
const state = vi.hoisted(() => ({ fresh: vi.fn(), map: vi.fn() }));
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), hasRoute: () => false }),
}));
vi.mock('@tak-ps/vue-tabler', async (original) => ({
    ...(await original<typeof import('@tak-ps/vue-tabler')>()),
    TablerModal: { template: '<div class="modal-stub"><slot /></div>' },
}));
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
vi.mock('../lib/map-link.ts', () => ({ openOnMap: state.map }));
vi.mock('../lib/resolve-fresh.ts', () => ({ resolveOnFreshCopy: state.fresh }));
import WaspReportDialog from '../lib/WaspReportDialog.vue';
import type { Group } from '../lib/event-reports.ts';
import type { Reader } from '../lib/reader.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: { damageLevel: 'HEAVY' }, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row: WaspRow = {
    id: 'u1', callsign: 'NDS.FNZ.022', mission: 'aaaa', coordinates: [173.2, -41.2],
    wasp: wasp({ requests: [{ uid: 'r1', need: 'Water', notes: 'For 12 people', requested: new Date(Date.now() - 3600_000) }, { uid: 'r2', need: 'Lift', resolved: new Date('2026-01-01T10:00:00Z') }] }),
};
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const groups = (rows: WaspRow[] = [row]): Group[] => [{ guid: 'aaaa', name: 'NEL-USAR-1', state: 'ok', rows }];
const reader = (list: Group[]): Reader => ({ watch: (_m, on) => { on(list); return () => undefined; } });
// An app that can change markers, to show that the dialog still does not
const api = { feature: { add: () => undefined }, attachments: { list: async () => [], url: async () => '' }, profile: { get: async () => 'CHRIS' } } as unknown as PluginAPI;
const stubs = { WaspIcon: true };
function dialog(list = groups()) {
    return mount(WaspReportDialog, { props: { api, reader: reader(list), event: { id: 'e1', missions: [A] }, id: 'u1' }, global: { stubs } });
}
beforeEach(() => {
    state.fresh.mockReset();
    state.map.mockReset();
});
describe('WaspReportDialog', () => {
    it('shows the report with its requests, named by its callsign, with a link to open it on the map in a new tab', async () => {
        const w = dialog();
        await flushPromises();
        expect(w.text()).toContain('NDS.FNZ.022');
        const link = w.find('a');
        expect(link.attributes('href')).toBe('/cot/u1');
        expect(link.attributes('target')).toBe('_blank');
        expect(link.attributes('rel')).toBe('noopener');
        expect(w.text()).toContain('Heavy Damage Structure');
        expect(w.text()).toContain('Requests');
    });
    it('cannot change the report, though the app could change markers, but can resolve a request', async () => {
        const w = dialog();
        await flushPromises();
        expect(w.find('[title="Edit marker"]').exists()).toBe(false);
        expect(w.text()).not.toContain('Add Request');
        expect(w.text()).not.toContain('Add photo');
        await w.findAll('[role=tab]').find((b) => b.text().includes('Requests'))?.trigger('click');
        await flushPromises();
        expect(w.text()).toContain('Water');
        expect(w.text()).toContain('For 12 people');
        const resolveButtons = w.findAll('button').filter((b) => b.text() === 'Resolve');
        expect(resolveButtons).toHaveLength(1);
    });
    it('resolves the request on the copy the Data Sync has now, after asking', async () => {
        const w = dialog();
        await flushPromises();
        await w.findAll('[role=tab]').find((b) => b.text().includes('Requests'))?.trigger('click');
        await w.findAll('button').filter((b) => b.text() === 'Resolve')[0].trigger('click');
        expect(w.text()).toContain('Mark this request as resolved by you?');
        await w.findAll('button').filter((b) => b.text() === 'Resolve')[0].trigger('click');
        await flushPromises();
        expect(state.fresh).toHaveBeenCalledTimes(1);
        const call = state.fresh.mock.calls[0][0];
        expect(call.mission).toEqual({ guid: 'aaaa', name: 'NEL-USAR-1' });
        expect(call.requestUid).toBe('r1');
        expect(call.findRow()?.id).toBe('u1');
    });
    it('opens the report in a map tab that is open, and says so', async () => {
        state.map.mockResolvedValue('reused');
        const w = dialog();
        await flushPromises();
        await w.find('a').trigger('click');
        await flushPromises();
        expect(state.map).toHaveBeenCalledWith('u1');
        expect(w.find('[role=status]').text()).toBe('Opened in your map tab');
    });
    it('says nothing when it opened a new tab', async () => {
        state.map.mockResolvedValue('opened');
        const w = dialog();
        await flushPromises();
        await w.find('a').trigger('click');
        await flushPromises();
        expect(state.map).toHaveBeenCalledTimes(1);
        expect(w.find('[role=status]').exists()).toBe(false);
    });
    it('leaves a click with a modifier key to the browser', async () => {
        const w = dialog();
        await flushPromises();
        await w.find('a').trigger('click', { ctrlKey: true });
        await w.find('a').trigger('click', { shiftKey: true });
        expect(state.map).not.toHaveBeenCalled();
    });
    it('says so when the report is no longer in the Data Syncs of the Event', async () => {
        const w = dialog(groups([]));
        await flushPromises();
        expect(w.text()).toContain('This report is no longer in the Data Syncs of the Event.');
    });
    it('closes from the close button', async () => {
        const w = dialog();
        await flushPromises();
        await w.find('button.btn-close').trigger('click');
        expect(w.emitted('close')).toHaveLength(1);
    });
});

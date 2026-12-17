import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
import WaspEventTab from '../lib/WaspEventTab.vue';
import { addEventParts } from '../lib/eventParts.ts';
import { saveSetting } from '../lib/settings.ts';
import type { Group } from '../lib/event-reports.ts';
import type { Reader } from '../lib/reader.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const appApi = { cotTabs: {}, feature: {}, router: { resolve: () => ({ matched: [1] }), hasRoute: () => true } } as unknown as PluginAPI;
const boardApi = { feature: {}, router: { resolve: () => ({ matched: [] }), hasRoute: () => false } } as unknown as PluginAPI;
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (id: string, over: Partial<WaspObject>, mission: string): WaspRow => ({ id, callsign: over.callsign ?? id, wasp: wasp(over), mission });
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const C = { guid: 'cccc', name: 'NEL-Council' };
const shared = (mission: string) => row('u1', { callsign: 'S-001', fields: { damageLevel: 'HEAVY' }, updated: new Date('2026-01-01T10:00:00Z') }, mission);
const groups = (): Group[] => [
    { guid: A.guid, name: A.name, state: 'ok', rows: [shared('aaaa'), row('u2', { callsign: 'S-002', fields: { damageLevel: 'DESTROYED' }, updated: new Date('2026-01-01T11:00:00Z') }, 'aaaa')] },
    { guid: B.guid, name: B.name, state: 'ok', rows: [shared('bbbb'), row('w1', { callsign: 'S-002', fields: { damageLevel: 'LIGHT' }, updated: new Date('2026-01-01T09:00:00Z') }, 'bbbb')] },
    { guid: C.guid, name: C.name, state: 'hidden', rows: [] },
];
function readerOf(list: Group[]) {
    const stop = vi.fn();
    const watch = vi.fn((_missions: unknown, on: (g: Group[]) => void) => { on(list); return stop; });
    return { reader: { watch } as unknown as Reader, watch, stop };
}
const mountTab = (reader: Reader, missions = [A, B, C], open = vi.fn()) => mount(WaspEventTab, { props: { api: appApi, reader, event: { id: 'e1', missions }, open } });
beforeEach(() => saveSetting('event-mode', 'merged'));
describe('WaspEventTab', () => {
    it('shows the reports of the Event merged by default, a report of two Data Syncs once, with the Data Sync of each', async () => {
        const { reader, watch } = readerOf(groups());
        const wrapper = mountTab(reader);
        await flushPromises();
        expect(watch).toHaveBeenCalledWith([A, B, C], expect.any(Function));
        const cards = wrapper.findAll('button.card');
        // S-001 in both Data Syncs counts once, and the two reports called S-002 stay two reports
        expect(cards.map((c) => c.text())).toHaveLength(3);
        expect(wrapper.text()).toContain('3 structures');
        expect(wrapper.text()).toContain('NEL-USAR-1');
        expect(wrapper.text()).toContain('NEL-Welfare');
    });
    it('lists the open requests of the Event at the top, where they can be resolved', async () => {
        const withRequest = groups();
        withRequest[0].rows.push(row('u3', { callsign: 'S-003', requests: [{ uid: 'r1', need: 'Water', notes: 'For 12 people' }] }, 'aaaa'));
        const wrapper = mountTab(readerOf(withRequest).reader);
        await flushPromises();
        expect(wrapper.text()).toContain('WASP Requests');
        expect(wrapper.text().indexOf('WASP Requests')).toBeLessThan(wrapper.text().indexOf('Reports of the Event'));
        expect(wrapper.text()).toContain('For 12 people');
    });
    it('says that a Data Sync is not visible, not that it holds nothing', async () => {
        const wrapper = mountTab(readerOf(groups()).reader);
        await flushPromises();
        expect(wrapper.text()).toContain('1 of 3 Data Syncs not visible to you');
    });
    it('opens a report from its card', async () => {
        const open = vi.fn();
        const wrapper = mountTab(readerOf(groups()).reader, [A, B, C], open);
        await flushPromises();
        await wrapper.find('button.card').trigger('click');
        expect(open).toHaveBeenCalledWith('u2');
    });
    it('opens a report in a dialog over the Event on the Event Board page, which has no page for it', async () => {
        const wrapper = mount(WaspEventTab, {
            props: { api: boardApi, reader: readerOf(groups()).reader, event: { id: 'e1', missions: [A, B, C] }, open: vi.fn() },
            global: { stubs: { WaspReportDialog: { props: ['id'], template: '<div class="dialog">{{ id }}</div>' } } },
        });
        await flushPromises();
        await wrapper.findAll('button.card')[0].trigger('click');
        expect(wrapper.find('.dialog').text()).toBe('u2');
    });
    it('shows a group per Data Sync after the switch, with the unreadable one saying so, and keeps the choice', async () => {
        const wrapper = mountTab(readerOf(groups()).reader);
        await flushPromises();
        await wrapper.findAll('button.btn').find((b) => b.text() === 'By Data Sync')?.trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('Total, each report once');
        expect(wrapper.text()).toContain('Not visible to you. You are not in its channels.');
        expect(wrapper.text()).toContain('A report that is in two Data Syncs shows in each group and is counted once in the total.');
        // The first Data Sync with reports is open, the other is closed until it is opened
        expect(wrapper.findAll('button.card')).toHaveLength(2);
        await wrapper.findAll('button.wasp-fold').find((b) => b.text().includes('NEL-Welfare'))?.trigger('click');
        expect(wrapper.findAll('button.card')).toHaveLength(4);
        // The next tab that opens, on this device, starts in the same mode
        const next = mountTab(readerOf(groups()).reader);
        await flushPromises();
        expect(next.text()).toContain('Total, each report once');
    });
    it('shows a loading state until a Data Sync has been read, and says so when the Event has no reports', async () => {
        const loading = mountTab(readerOf([{ guid: A.guid, name: A.name, state: 'loading', rows: [] }]).reader, [A]);
        await flushPromises();
        expect(loading.text()).toContain('Loading WASP reports');
        const empty = mountTab(readerOf([{ guid: A.guid, name: A.name, state: 'ok', rows: [] }]).reader, [A]);
        await flushPromises();
        expect(empty.text()).toContain('No WASP reports in the Data Syncs of this Event.');
    });
    it('stops watching when it goes away', async () => {
        const { reader, stop } = readerOf(groups());
        const wrapper = mountTab(reader);
        await flushPromises();
        wrapper.unmount();
        expect(stop).toHaveBeenCalled();
    });
});
describe('addEventParts', () => {
    function fakeApi() {
        const api = { eventTabs: { add: vi.fn(), remove: vi.fn() }, eventCardRows: { add: vi.fn(), remove: vi.fn() }, eventSections: { add: vi.fn(), remove: vi.fn() }, router: { resolve: vi.fn(() => ({ matched: [] })), hasRoute: vi.fn(() => false), push: vi.fn() } };
        return { api: api as unknown as PluginAPI, mocks: api };
    }
    it('adds the WASP tab for an Event that has Data Syncs only, and takes it off again', () => {
        const { api, mocks } = fakeApi();
        const undo = addEventParts(api, readerOf([]).reader);
        const tab = mocks.eventTabs.add.mock.calls[0][0] as { key: string; label: string; match: (e: unknown) => boolean };
        expect(tab).toMatchObject({ key: 'wasp', label: 'WASP' });
        const event = { id: 'e1', name: 'Flood', active: true, metadata: {} };
        expect(tab.match({ ...event, missions: [A] })).toBe(true);
        expect(tab.match({ ...event, missions: [] })).toBe(false);
        // A CloudTAK that does not pass the Data Syncs of an Event has no tab
        expect(tab.match(event)).toBe(false);
        undo();
        expect(mocks.eventTabs.remove).toHaveBeenCalledWith('wasp');
    });
});

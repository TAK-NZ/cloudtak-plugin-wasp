import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
vi.mock('../lib/server.ts', () => ({ server: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() } }));
import WaspCardRow from '../lib/WaspCardRow.vue';
import { addEventParts } from '../lib/eventParts.ts';
import type { Group } from '../lib/event-reports.ts';
import type { Reader } from '../lib/reader.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (id: string, over: Partial<WaspObject>, mission: string): WaspRow => ({ id, callsign: id, wasp: wasp(over), mission });
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const C = { guid: 'cccc', name: 'NEL-Council' };
const ok = (m: { guid: string; name: string }, rows: WaspRow[]): Group => ({ guid: m.guid, name: m.name, state: 'ok', rows });
const state = (m: { guid: string; name: string }, s: Group['state']): Group => ({ guid: m.guid, name: m.name, state: s, rows: [] });
const readerOf = (list: Group[]): Reader => ({ watch: (_m, on) => { on(list); return () => undefined; } });
async function card(list: Group[], missions = [A, B, C]) {
    const wrapper = mount(WaspCardRow, { props: { reader: readerOf(list), event: { id: 'e1', missions } } });
    await flushPromises();
    return wrapper;
}
const busy = (): WaspRow[] => [
    row('s1', { counts: { confirmedVictims: 2, potentialVictims: 1, confirmedCasualties: 0, potentialCasualties: 0 }, requests: [{ need: 'water' }] }, 'aaaa'),
    row('s2', { requests: [{ need: 'lift' }] }, 'aaaa'),
    row('s3', {}, 'aaaa'),
];
describe('WaspCardRow', () => {
    it('says what the Data Syncs of the Event hold, in one line', async () => {
        const wrapper = await card([ok(A, busy()), ok(B, [])], [A, B]);
        expect(wrapper.text()).toContain('WASP 3 structures · 3 live victims · 2 open requests');
    });
    it('draws a bar of how many of the requests are resolved, as the checklists of an Event have', async () => {
        const done = new Date('2026-01-01T10:00:00Z');
        const rows = [...busy(), row('s4', { requests: [{ need: 'food', resolved: done }, { need: 'lift', resolved: done }] }, 'aaaa')];
        const wrapper = await card([ok(A, rows)], [A]);
        expect(wrapper.find('[role=progressbar]').attributes('aria-valuenow')).toBe('2');
        expect(wrapper.find('[role=progressbar]').attributes('aria-valuemax')).toBe('4');
        expect(wrapper.text()).toContain('2/4');
        expect(wrapper.find('.progress-bar').attributes('style')).toContain('width: 50%');
    });
    it('draws the bar in green when every request is resolved, and no bar when there are no requests', async () => {
        const done = new Date('2026-01-01T10:00:00Z');
        const all = await card([ok(A, [row('s1', { requests: [{ need: 'food', resolved: done }] }, 'aaaa')])], [A]);
        expect(all.find('.progress-bar').classes()).toContain('bg-green');
        const none = await card([ok(A, [row('s1', {}, 'aaaa')])], [A]);
        expect(none.find('[role=progressbar]').exists()).toBe(false);
    });
    it('draws no bar when the Data Syncs cannot be seen', async () => {
        expect((await card([state(C, 'hidden')], [C])).find('[role=progressbar]').exists()).toBe(false);
    });
    it('names the Data Syncs the user cannot see next to what the others hold', async () => {
        const wrapper = await card([ok(A, busy()), ok(B, []), state(C, 'hidden')]);
        expect(wrapper.text()).toContain('3 structures · 3 live victims · 2 open requests');
        expect(wrapper.text()).toContain('1 of 3 Data Syncs not visible to you');
    });
    it('does not say zero when none of the Data Syncs can be seen', async () => {
        const wrapper = await card([state(C, 'hidden')], [C]);
        expect(wrapper.text()).toBe('WASP Data Syncs not visible to you');
        expect(wrapper.text()).not.toContain('0');
    });
    it('says when the Data Syncs could not be read at all', async () => {
        expect((await card([state(C, 'error')], [C])).text()).toBe('WASP Data Syncs could not be read');
    });
    it('draws nothing while the Data Syncs are read, or when they hold no reports', async () => {
        expect((await card([state(A, 'loading'), state(B, 'loading')], [A, B])).find('.wasp-card-row').exists()).toBe(false);
        expect((await card([ok(A, []), ok(B, [])], [A, B])).find('.wasp-card-row').exists()).toBe(false);
    });
});
describe('addEventParts row', () => {
    const fake = (extra: Record<string, unknown> = {}) => {
        const api = {
            eventTabs: { add: vi.fn(), remove: vi.fn() },
            eventCardRows: { add: vi.fn(), remove: vi.fn() },
            eventSections: { add: vi.fn(), remove: vi.fn() },
            router: { resolve: vi.fn(() => ({ matched: [] })), hasRoute: vi.fn(() => false), push: vi.fn() },
            ...extra,
        };
        return { api: api as unknown as PluginAPI, mocks: api };
    };
    it('adds a row to the card of an Event that has Data Syncs, and takes it off again', () => {
        const { api, mocks } = fake();
        const undo = addEventParts(api, readerOf([]));
        const row = mocks.eventCardRows.add.mock.calls[0][0] as { key: string; match: (e: unknown) => boolean };
        expect(row.key).toBe('wasp');
        expect(row.match({ id: 'e1', missions: [A] })).toBe(true);
        expect(row.match({ id: 'e1', missions: [] })).toBe(false);
        undo();
        expect(mocks.eventCardRows.remove).toHaveBeenCalledWith('wasp');
        expect(mocks.eventTabs.remove).toHaveBeenCalledWith('wasp');
    });
    it('adds the requests to the Details of an Event that has Data Syncs, and takes them off again', () => {
        const { api, mocks } = fake();
        const undo = addEventParts(api, readerOf([]));
        const section = mocks.eventSections.add.mock.calls[0][0] as { key: string; match: (e: unknown) => boolean };
        expect(section.key).toBe('wasp');
        expect(section.match({ id: 'e1', missions: [A] })).toBe(true);
        expect(section.match({ id: 'e1', missions: [] })).toBe(false);
        undo();
        expect(mocks.eventSections.remove).toHaveBeenCalledWith('wasp');
    });
    it('keeps the tab and the row on a CloudTAK that has no sections in Details', () => {
        const { api, mocks } = fake({ eventSections: undefined });
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const undo = addEventParts(api, readerOf([]));
        expect(mocks.eventTabs.add).toHaveBeenCalled();
        expect(mocks.eventCardRows.add).toHaveBeenCalled();
        expect(() => undo()).not.toThrow();
    });
    it('keeps the tab on a CloudTAK that has no rows on cards', () => {
        const { api, mocks } = fake({ eventCardRows: undefined });
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const undo = addEventParts(api, readerOf([]));
        expect(mocks.eventTabs.add).toHaveBeenCalled();
        expect(() => undo()).not.toThrow();
        expect(mocks.eventTabs.remove).toHaveBeenCalled();
    });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';
const state = vi.hoisted(() => ({
    missions: [] as Array<{ guid: string; name: string; writable: boolean }>,
    active: undefined as string | undefined,
    events: [] as unknown[],
    placePoint: vi.fn(),
    push: vi.fn(),
}));
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: state.push, replace: vi.fn(), back: vi.fn(), hasRoute: () => true }),
}));
vi.mock('../lib/host.ts', async (original) => ({
    ...(await original<typeof import('../lib/host.ts')>()),
    canCreate: () => true,
    drawOf: () => ({ placePoint: state.placePoint }),
    missionsOf: () => ({
        subscribed: () => ({ subscribe: (o: { next: (v: unknown) => void }) => { o.next(state.missions); return { unsubscribe: () => undefined }; } }),
        active: () => state.active,
    }),
}));
vi.mock('../lib/server.ts', () => ({
    server: {
        origin: () => 'https://cot.test',
        token: async () => 'tok',
        fetch: async () => new Response(JSON.stringify({ total: state.events.length, items: state.events })),
    },
}));
vi.mock('../lib/map-preview.ts', () => ({ WaspPlacementPreview: class { show() { /* none */ } clear() { /* none */ } } }));
import WaspPalette from '../lib/WaspPalette.vue';
import { saveSetting } from '../lib/settings.ts';
const usar = { guid: 'aaaa', name: 'NEL-USAR-1', writable: true };
const welfare = { guid: 'bbbb', name: 'NEL-Welfare', writable: true };
const akl = { guid: 'cccc', name: 'AKL-Exercise', writable: true };
const ev = (id: string, name: string, ...missions: Array<{ guid: string; name: string }>) => ({ id, name, active: true, missions: missions.map((m) => ({ guid: m.guid, name: m.name })) });
const api = { feature: { list: async () => [] } } as unknown as PluginAPI;
async function open(opts: { event?: string; active?: string; missions?: typeof state.missions; events?: unknown[] }) {
    state.missions = opts.missions ?? [usar, welfare, akl];
    state.active = opts.active;
    state.events = opts.events ?? [ev('e1', 'Flood response Nelson', usar, welfare), ev('e2', 'Exercise Kowhai')];
    saveSetting('palette-event', opts.event ?? '');
    const wrapper = mount(WaspPalette, {
        props: { api },
        global: { stubs: { MenuTemplate: { template: '<div><slot /></div>' }, WaspIcon: true, WaspPlacementDetails: true } },
    });
    await flushPromises();
    return wrapper;
}
const tile = (w: Awaited<ReturnType<typeof open>>) => w.find('button.wasp-tile');
beforeEach(() => {
    state.placePoint.mockReset();
    state.push.mockReset();
    saveSetting('ask-details', false);
    saveSetting('favourites', []);
});
describe('WaspPalette filing', () => {
    it('A. files for an Event in the active Data Sync when it is one of the Event\'s', async () => {
        const w = await open({ event: 'e1', active: 'bbbb' });
        expect(w.text()).toContain('Filed in Data Sync');
        expect(w.text()).toContain('NEL-Welfare');
        expect(w.text()).toContain('Active');
        expect(tile(w).attributes('disabled')).toBeUndefined();
    });
    it('B. makes the user choose among the Event\'s Data Syncs when none is active, and places nothing until they do', async () => {
        const w = await open({ event: 'e1' });
        expect(w.text()).toContain('None of this Event\'s Data Syncs is active');
        expect(w.findAll('#wasp-sync option').map((o) => o.text())).toEqual(['Choose a Data Sync', 'NEL-USAR-1', 'NEL-Welfare']);
        expect(tile(w).attributes('disabled')).toBeDefined();
        await w.find('#wasp-sync').setValue('bbbb');
        expect(tile(w).attributes('disabled')).toBeUndefined();
    });
    it('C. says an Event has no Data Sync and opens its page to make one', async () => {
        const w = await open({ event: 'e2', active: 'aaaa' });
        expect(w.text()).toContain('This Event has no Data Sync');
        expect(tile(w).attributes('disabled')).toBeDefined();
        await w.findAll('button').find((b) => b.text() === 'Open the Event')?.trigger('click');
        expect(state.push).toHaveBeenCalledWith('/event/e2/details');
    });
    it('D. does not file in an active Data Sync that is not one of the Event\'s', async () => {
        const w = await open({ event: 'e1', active: 'cccc' });
        expect(w.text()).toContain('Your active Data Sync is not one of this Event\'s');
        expect(w.findAll('#wasp-sync option').map((o) => o.text())).not.toContain('AKL-Exercise');
        expect(tile(w).attributes('disabled')).toBeDefined();
    });
    it('E. makes the user choose or create a Data Sync when there is no Event and none is active', async () => {
        const w = await open({});
        expect(w.text()).toContain('You have no active Data Sync');
        expect(tile(w).attributes('disabled')).toBeDefined();
        await w.findAll('button').find((b) => b.text() === 'Create a Data Sync')?.trigger('click');
        expect(state.push).toHaveBeenCalledWith('/menu/missions/new');
    });
    it('F. files in the active Data Sync when there is no Event, and puts the marker in it', async () => {
        const w = await open({ active: 'cccc' });
        expect(w.text()).toContain('AKL-Exercise');
        await tile(w).trigger('click');
        await flushPromises();
        expect(state.placePoint).toHaveBeenCalledTimes(1);
        const built = await state.placePoint.mock.calls[0][0].build({ properties: { id: 'new-1' }, position: [173.2, -41.2], creator: { uid: 'u', callsign: 'CHRIS', type: 'a-f-G' } });
        expect(built.mission).toBe('cccc');
    });
    it('files a marker for an Event in that Event\'s Data Sync, not the active one', async () => {
        const w = await open({ event: 'e1', active: 'cccc' });
        await w.find('#wasp-sync').setValue('aaaa');
        await tile(w).trigger('click');
        await flushPromises();
        const built = await state.placePoint.mock.calls[0][0].build({ properties: { id: 'new-2' }, position: [173.2, -41.2], creator: { uid: 'u', callsign: 'CHRIS', type: 'a-f-G' } });
        expect(built.mission).toBe('aaaa');
    });
    it('offers no Event choice when the server lists none, and files in the active Data Sync', async () => {
        const w = await open({ active: 'aaaa', events: [] });
        expect(w.find('#wasp-event').exists()).toBe(false);
        expect(w.text()).toContain('NEL-USAR-1');
    });
    it('treats an Event that is gone as no Event', async () => {
        const w = await open({ event: 'gone', active: 'aaaa' });
        expect((w.find('#wasp-event').element as HTMLSelectElement).value).toBe('');
        expect(w.text()).toContain('NEL-USAR-1');
    });
    it('tells two Data Syncs with the same name apart by a piece of the GUID', async () => {
        const w = await open({ missions: [{ guid: 'aaaa1111', name: 'Search', writable: true }, { guid: 'bbbb2222', name: 'Search', writable: true }] });
        expect(w.findAll('#wasp-sync option').map((o) => o.text())).toEqual(['Choose a Data Sync', 'Search (aaaa)', 'Search (bbbb)']);
    });
});

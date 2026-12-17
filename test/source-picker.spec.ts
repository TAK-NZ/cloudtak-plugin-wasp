import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import WaspSourcePicker from '../lib/WaspSourcePicker.vue';
import type { EventChoice, Source } from '../lib/source.ts';
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const flood: EventChoice = { id: 'e1', name: 'Flood response Nelson', active: true, missions: [A, B] };
const cyclone: EventChoice = { id: 'e2', name: 'Cyclone recovery', active: true, missions: [A] };
function picker(source: Source = { kind: 'all' }) {
    return mount(WaspSourcePicker, { props: { source, label: 'Everything on the map', events: [flood, cyclone], subscribed: [A, B] } });
}
const emitted = (w: ReturnType<typeof picker>): Source[] => (w.emitted('update:source') ?? []).map((e) => e[0] as Source);
describe('WaspSourcePicker', () => {
    it('is closed until it is opened, then offers everything, the Events and the subscribed Data Syncs', async () => {
        const w = picker();
        expect(w.find('.list-group').exists()).toBe(false);
        await w.find('#wasp-source').trigger('click');
        expect(w.text()).toContain('Everything on the map');
        expect(w.text()).toContain('Flood response Nelson (2 Data Syncs)');
        expect(w.text()).toContain('Cyclone recovery (1 Data Sync)');
        expect(w.text()).toContain('NEL-USAR-1');
        expect(w.text()).toContain('NEL-Welfare');
    });
    it('picks an Event and closes', async () => {
        const w = picker();
        await w.find('#wasp-source').trigger('click');
        await w.findAll('button.list-group-item').find((b) => b.text().startsWith('Flood'))?.trigger('click');
        expect(emitted(w)).toEqual([{ kind: 'event', id: 'e1' }]);
        expect(w.find('.list-group').exists()).toBe(false);
    });
    it('picks Data Syncs one by one, stays open, and goes back to everything when the last one is unticked', async () => {
        const w = picker({ kind: 'syncs', guids: ['aaaa'] });
        await w.find('#wasp-source').trigger('click');
        const boxes = w.findAll('input[type=checkbox]');
        expect((boxes[0].element as HTMLInputElement).checked).toBe(true);
        expect((boxes[1].element as HTMLInputElement).checked).toBe(false);
        await boxes[1].trigger('change');
        await boxes[0].trigger('change');
        expect(emitted(w)).toEqual([{ kind: 'syncs', guids: ['aaaa', 'bbbb'] }, { kind: 'all' }]);
        expect(w.find('.list-group').exists()).toBe(true);
    });
    it('goes back to everything on the map', async () => {
        const w = picker({ kind: 'event', id: 'e1' });
        await w.find('#wasp-source').trigger('click');
        await w.findAll('button.list-group-item').find((b) => b.text() === 'Everything on the map')?.trigger('click');
        expect(emitted(w)).toEqual([{ kind: 'all' }]);
    });
});

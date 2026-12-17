import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import WaspReportCard from '../lib/WaspReportCard.vue';
import { filterHint } from '../lib/filters.ts';
import { listRequests, openRequestList } from '../lib/requests.ts';
import WaspSummary from '../lib/WaspSummary.vue';
import { summarise } from '../lib/event-reports.ts';
import type { WaspObject } from '../lib/schema.ts';
import type { WaspRow } from '../lib/state.ts';
const wasp = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (over: Partial<WaspObject>): WaspRow => ({ id: 'u1', callsign: 'NDS.FNZ.022', wasp: wasp(over), mission: 'aaaa' });
const done = new Date('2026-01-01T10:00:00Z');
describe('listRequests', () => {
    it('titles a request by its need, else its notes, else the word Request, with the notes as detail when there is a need', () => {
        const list = listRequests(wasp({ requests: [{ need: 'Water', notes: 'For 12 people' }, { notes: 'requestghggg' }, {}] }));
        expect(list.map((r) => [r.title, r.detail])).toEqual([['Water', 'For 12 people'], ['requestghggg', undefined], ['Request', undefined]]);
    });
    it('lists the requests of the victims in the report after its own, naming the victim, and knows which are resolved', () => {
        const list = listRequests(wasp({
            requests: [{ need: 'Lift' }, { need: 'Food', resolved: done }],
            victims: [{ callsign: 'CV.ORG.006', requests: [{ need: 'Medic' }] } as never, { state: 'POTENTIAL', requests: [{ notes: 'Blanket' }] } as never],
        }));
        expect(list.map((r) => [r.title, r.from, r.resolved])).toEqual([
            ['Lift', undefined, false], ['Food', undefined, true], ['Medic', 'CV.ORG.006', false], ['Blanket', 'Potential', false],
        ]);
        expect(openRequestList(wasp({ requests: [{ need: 'Lift' }, { need: 'Food', resolved: done }] })).map((r) => r.title)).toEqual(['Lift']);
    });
});
describe('WaspReportCard requests', () => {
    const card = (over: Partial<WaspObject>) => mount(WaspReportCard, { props: { row: row(over), now: Date.now() } });
    it('shows the text of the open requests, and leaves out the resolved ones', () => {
        const text = card({ requests: [{ need: 'Water', notes: 'For 12 people' }, { notes: 'jfyjgg', resolved: done }] }).text();
        expect(text).toContain('Request');
        expect(text).toContain('Water');
        expect(text).toContain('For 12 people');
        expect(text).not.toContain('jfyjgg');
    });
    it('names the victim a request is for', () => {
        expect(card({ victims: [{ callsign: 'CV.ORG.006', requests: [{ need: 'Medic' }] } as never] }).text()).toContain('Medic (for CV.ORG.006)');
    });
    it('shows three requests and says how many more there are', () => {
        const requests = ['A', 'B', 'C', 'D', 'E'].map((need) => ({ need }));
        const wrapper = card({ requests });
        expect(wrapper.findAll('.badge').filter((b) => b.text() === 'Request')).toHaveLength(3);
        expect(wrapper.text()).toContain('and 2 more open requests');
    });
    it('shows nothing about requests for a report that has none open', () => {
        expect(card({ requests: [{ need: 'Water', resolved: done }] }).text()).not.toContain('Request');
    });
});
describe('what the numbers count', () => {
    it('says the filter counts reports', () => {
        expect(filterHint('unresolved', 3)).toBe('3 reports with an unresolved request');
        expect(filterHint('live', 1)).toBe('1 report with live victims');
    });
    it('says in how many reports the open requests are, when that is not the same number', () => {
        const rows = [row({ requests: [{ need: 'a' }, { need: 'b' }] }), row({ requests: [{ need: 'c' }] })];
        const text = mount(WaspSummary, { props: { title: 'Total', summary: summarise(rows) } }).text();
        expect(text).toContain('Requests: 3 open in 2 reports');
        const same = mount(WaspSummary, { props: { title: 'Total', summary: summarise([row({ requests: [{ need: 'a' }] })]) } }).text();
        expect(same).toContain('Requests: 1 open');
        expect(same).not.toContain('open in');
    });
});

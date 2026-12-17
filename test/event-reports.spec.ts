import { describe, expect, it } from 'vitest';
import { mergeGroups, missionsOf, summarise, summaryLine, unreadable } from '../lib/event-reports.ts';
import type { Group } from '../lib/event-reports.ts';
import type { WaspRow } from '../lib/state.ts';
import type { WaspObject } from '../lib/schema.ts';
const base = (over: Partial<WaspObject>): WaspObject => ({ kind: 'structure', fields: {}, requests: [], searches: [], floors: [], victims: [], warnings: [], ...over });
const row = (id: string, wasp: Partial<WaspObject>, mission?: string): WaspRow => ({ id, callsign: id, wasp: base(wasp), mission });
const at = (iso: string): Date => new Date(iso);
const group = (guid: string, rows: WaspRow[], state: Group['state'] = 'ok'): Group => ({ guid, name: guid.toUpperCase(), state, rows });
describe('missionsOf', () => {
    it('reads the Data Syncs of an Event and names a nameless one by its GUID', () => {
        expect(missionsOf({ missions: [{ guid: 'a', name: 'Alpha' }, { guid: 'b' }] })).toEqual([{ guid: 'a', name: 'Alpha' }, { guid: 'b', name: 'b' }]);
    });
    it('gives none for an Event of a CloudTAK that does not pass them, and skips repeats and junk', () => {
        expect(missionsOf(undefined)).toEqual([]);
        expect(missionsOf({})).toEqual([]);
        expect(missionsOf({ missions: [{ guid: 'a', name: 'A' }, { guid: 'a', name: 'again' }, { guid: 3 as unknown as string }, {}] })).toEqual([{ guid: 'a', name: 'A' }]);
    });
});
describe('mergeGroups', () => {
    it('counts a report that two Data Syncs hold once, with both Data Syncs listed', () => {
        const merged = mergeGroups([
            group('usar', [row('u1', { updated: at('2026-01-01T10:00:00Z') }, 'usar'), row('u2', { updated: at('2026-01-01T11:00:00Z') }, 'usar')]),
            group('welfare', [row('u1', { updated: at('2026-01-01T10:00:00Z') }, 'welfare'), row('w1', { updated: at('2026-01-01T09:00:00Z') }, 'welfare')]),
        ]);
        expect(merged.map((m) => m.row.id)).toEqual(['u2', 'u1', 'w1']);
        expect(merged.find((m) => m.row.id === 'u1')?.missions).toEqual(['usar', 'welfare']);
    });
    it('keeps the copy that changed most recently, and the first Data Sync on a tie', () => {
        const older = row('u1', { updated: at('2026-01-01T10:00:00Z'), notes: 'old' }, 'usar');
        const newer = row('u1', { updated: at('2026-01-01T12:00:00Z'), notes: 'new' }, 'welfare');
        expect(mergeGroups([group('usar', [older]), group('welfare', [newer])])[0].row.wasp.notes).toBe('new');
        const same = row('u1', { updated: at('2026-01-01T10:00:00Z'), notes: 'second' }, 'welfare');
        expect(mergeGroups([group('usar', [older]), group('welfare', [same])])[0].row.wasp.notes).toBe('old');
    });
    it('keeps two reports with the same WASP ID but different UIDs as two reports', () => {
        const a = row('uid-a', { callsign: 'S-002' }, 'usar');
        const b = row('uid-b', { callsign: 'S-002' }, 'welfare');
        expect(mergeGroups([group('usar', [a]), group('welfare', [b])])).toHaveLength(2);
    });
    it('leaves out the reports of a Data Sync that was not read, so nothing it holds is counted', () => {
        const merged = mergeGroups([group('usar', [row('u1', {})]), group('council', [row('x1', {})], 'hidden'), group('slow', [], 'loading'), group('down', [row('x2', {})], 'error')]);
        expect(merged.map((m) => m.row.id)).toEqual(['u1']);
    });
});
describe('summarise', () => {
    it('counts structures by damage level, and a structure without a level as no damage', () => {
        const sum = summarise([
            row('a', { fields: { damageLevel: 'HEAVY' } }),
            row('b', { fields: { damageLevel: 'HEAVY' } }),
            row('c', { fields: { damageLevel: 'DESTROYED' } }),
            row('d', {}),
            row('e', { kind: 'vehicle' }),
        ]);
        expect(sum.structures).toBe(4);
        expect(sum.damage).toEqual({ HEAVY: 2, DESTROYED: 1, NONE: 1 });
        expect(sum.reports).toBe(5);
    });
    it('counts a victim report as one victim, live or fatal as ATAK does, and a victim inside a structure through its counts', () => {
        const sum = summarise([
            row('v1', { kind: 'victim', subject: { state: 'CONFIRMED', requests: [] } as never }),
            row('v2', { kind: 'victim', subject: { state: 'FATAL_POTENTIAL', requests: [] } as never }),
            row('v3', { kind: 'victim', subject: { state: 'FATAL_CONFIRMED', requests: [] } as never }),
            row('s1', { counts: { confirmedVictims: 2, potentialVictims: 1, confirmedCasualties: 1, potentialCasualties: 0 } }),
        ]);
        // v1 live, v2 live and possibly fatal, v3 fatal, and 3 live and 1 fatal in the structure
        expect(sum.liveVictims).toBe(2 + 3);
        expect(sum.fatalities).toBe(2 + 1);
    });
    it('counts open and resolved requests on a report and on the victims inside it', () => {
        const sum = summarise([
            row('s1', {
                requests: [{ need: 'water' }, { need: 'lift', resolved: at('2026-01-01T10:00:00Z') }],
                victims: [{ requests: [{ need: 'medic' }] } as never],
            }),
            row('s2', { requests: [{ need: 'food', resolved: at('2026-01-01T10:00:00Z') }] }),
        ]);
        expect(sum.openRequests).toBe(2);
        expect(sum.closedRequests).toBe(2);
    });
    it('counts the reports that hold open requests and live victims, which is what the filters count', () => {
        const sum = summarise([
            row('s1', { requests: [{ need: 'water' }, { need: 'lift' }], counts: { confirmedVictims: 3, potentialVictims: 0, confirmedCasualties: 0, potentialCasualties: 0 } }),
            row('s2', { requests: [{ need: 'food', resolved: at('2026-01-01T10:00:00Z') }] }),
            row('s3', { victims: [{ requests: [{ need: 'medic' }] } as never] }),
        ]);
        // Three open requests in two reports, and three victims in one
        expect(sum.openRequests).toBe(3);
        expect(sum.reportsWithOpenRequests).toBe(2);
        expect(sum.liveVictims).toBe(3);
        expect(sum.reportsWithLiveVictims).toBe(1);
    });
});
describe('summaryLine', () => {
    it('is the line of the card and leaves out a part that is 0', () => {
        const sum = { reports: 9, structures: 7, damage: {}, liveVictims: 3, fatalities: 0, openRequests: 2, closedRequests: 0, reportsWithOpenRequests: 2, reportsWithLiveVictims: 2 };
        expect(summaryLine(sum)).toBe('7 structures · 3 live victims · 2 open requests');
        expect(summaryLine({ ...sum, structures: 1, liveVictims: 0, openRequests: 1 })).toBe('1 structure · 1 open request');
    });
    it('falls back to the number of reports for reports that are none of those', () => {
        expect(summaryLine({ reports: 2, structures: 0, damage: {}, liveVictims: 0, fatalities: 0, openRequests: 0, closedRequests: 0, reportsWithOpenRequests: 0, reportsWithLiveVictims: 0 })).toBe('2 reports');
        expect(summaryLine({ reports: 0, structures: 0, damage: {}, liveVictims: 0, fatalities: 0, openRequests: 0, closedRequests: 0, reportsWithOpenRequests: 0, reportsWithLiveVictims: 0 })).toBe('');
    });
});
describe('unreadable', () => {
    it('counts the Data Syncs that were not read, by why', () => {
        expect(unreadable([group('a', []), group('b', [], 'hidden'), group('c', [], 'error'), group('d', [], 'loading')])).toEqual({ hidden: 1, error: 1, loading: 1, total: 4 });
    });
});

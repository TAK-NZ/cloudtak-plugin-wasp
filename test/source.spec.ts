import { describe, expect, it, vi } from 'vitest';
import { listEvents } from '../lib/events.ts';
import { resolveSource, sanitizeSource } from '../lib/source.ts';
import type { EventChoice } from '../lib/source.ts';
import type { ServerHost } from '../lib/server.ts';
const A = { guid: 'aaaa', name: 'NEL-USAR-1' };
const B = { guid: 'bbbb', name: 'NEL-Welfare' };
const flood: EventChoice = { id: 'e1', name: 'Flood response Nelson', active: true, missions: [A, B] };
describe('resolveSource', () => {
    it('stands for nothing in particular for everything on the map', () => {
        expect(resolveSource({ kind: 'all' }, [flood], [A])).toEqual({});
    });
    it('stands for the Data Syncs of an Event', () => {
        expect(resolveSource({ kind: 'event', id: 'e1' }, [flood], [])).toEqual({ scope: { label: 'Event: Flood response Nelson', missions: [A, B] } });
    });
    it('says that an Event is missing when it is no longer there, so the list can say so', () => {
        expect(resolveSource({ kind: 'event', id: 'gone' }, [flood], [])).toEqual({ missing: true });
    });
    it('names Data Syncs picked one by one from the ones the user is subscribed to', () => {
        expect(resolveSource({ kind: 'syncs', guids: ['aaaa'] }, [], [A, B]).scope).toEqual({ label: 'Data Sync: NEL-USAR-1', missions: [A] });
        expect(resolveSource({ kind: 'syncs', guids: ['aaaa', 'bbbb'] }, [], [A, B]).scope?.label).toBe('Data Syncs: NEL-USAR-1, NEL-Welfare');
        expect(resolveSource({ kind: 'syncs', guids: ['zzzz'] }, [], [A]).scope?.missions).toEqual([{ guid: 'zzzz', name: 'zzzz' }]);
    });
});
describe('sanitizeSource', () => {
    it('keeps a source of a good shape and falls back to everything for any other', () => {
        expect(sanitizeSource({ kind: 'event', id: 'e1' })).toEqual({ kind: 'event', id: 'e1' });
        expect(sanitizeSource({ kind: 'syncs', guids: ['a', 'a', 3, ''] })).toEqual({ kind: 'syncs', guids: ['a'] });
        for (const bad of [undefined, null, 'x', {}, { kind: 'event' }, { kind: 'syncs', guids: [] }, { kind: 'syncs', guids: 'a' }, { kind: 'other' }]) {
            expect(sanitizeSource(bad)).toEqual({ kind: 'all' });
        }
    });
});
describe('listEvents', () => {
    const host = (fetch: ServerHost['fetch'], token = 'tok'): ServerHost => ({ origin: () => 'https://cot.test/', token: () => token, fetch });
    it('lists the Events that have Data Syncs, with the token of the user', async () => {
        const fetch = vi.fn(async () => new Response(JSON.stringify({ total: 3, items: [
            { id: 'e1', name: 'Flood', active: true, missions: [{ guid: 'aaaa', name: 'A' }] },
            { id: 'e2', name: 'No Data Sync', active: true, missions: [] },
            { id: 'e3', name: 'Ended', active: false, missions: [{ guid: 'bbbb', name: 'B' }, { guid: 5 }] },
        ] })));
        const events = await listEvents(host(fetch));
        expect(events).toEqual([
            { id: 'e1', name: 'Flood', active: true, missions: [{ guid: 'aaaa', name: 'A' }] },
            { id: 'e3', name: 'Ended', active: false, missions: [{ guid: 'bbbb', name: 'B' }] },
        ]);
        const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
        expect(url.startsWith('https://cot.test/api/core/event?')).toBe(true);
        expect(init.headers).toEqual({ Authorization: 'Bearer tok', Accept: 'application/json' });
    });
    it('gives none for a user who is not signed in, and throws for a server that refuses', async () => {
        expect(await listEvents(host(vi.fn(), ''))).toEqual([]);
        await expect(listEvents(host(vi.fn(async () => new Response('{}', { status: 500 }))))).rejects.toThrow('The server answered 500');
    });
});

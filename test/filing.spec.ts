import { describe, expect, it } from 'vitest';
import { resolveFiling } from '../lib/filing.ts';
import type { HostMission } from '../lib/host.ts';
import type { EventChoice } from '../lib/source.ts';
const usar: HostMission = { guid: 'aaaa', name: 'NEL-USAR-1', writable: true };
const welfare: HostMission = { guid: 'bbbb', name: 'NEL-Welfare', writable: true };
const akl: HostMission = { guid: 'cccc', name: 'AKL-Exercise', writable: true };
const event = (...missions: HostMission[]): EventChoice => ({ id: 'e1', name: 'Flood', active: true, missions: missions.map((m) => ({ guid: m.guid, name: m.name })) });
describe('resolveFiling with no Event', () => {
    it('files in the active Data Sync', () => {
        expect(resolveFiling({ writable: [usar, akl], active: 'cccc' })).toEqual({ state: 'ready', mission: 'cccc', active: true });
    });
    it('makes the user choose when none is active, even when there is only one to choose from', () => {
        expect(resolveFiling({ writable: [usar, akl] })).toEqual({ state: 'choose', options: [usar, akl], reason: 'none-active' });
        expect(resolveFiling({ writable: [usar] })).toEqual({ state: 'choose', options: [usar], reason: 'none-active' });
    });
    it('files in the one the user chose when none is active', () => {
        expect(resolveFiling({ writable: [usar, akl], picked: 'aaaa' })).toEqual({ state: 'ready', mission: 'aaaa', active: false });
    });
    it('does not file in an active Data Sync the user cannot add to, nor in a choice that is gone', () => {
        expect(resolveFiling({ writable: [usar], active: 'zzzz', picked: 'yyyy' }).state).toBe('choose');
    });
    it('says there is none when the user can add to no Data Sync', () => {
        expect(resolveFiling({ writable: [], active: 'aaaa' })).toEqual({ state: 'no-sync' });
    });
});
describe('resolveFiling for an Event', () => {
    it('files in the active Data Sync when it is one of the Event\'s', () => {
        expect(resolveFiling({ event: event(usar, welfare), writable: [usar, welfare, akl], active: 'bbbb' })).toEqual({ state: 'ready', mission: 'bbbb', active: true });
    });
    it('makes the user choose among the Event\'s Data Syncs when none is active, and offers only those they can add to', () => {
        const ev = event(usar, welfare, { guid: 'dddd', name: 'Not subscribed', writable: true });
        expect(resolveFiling({ event: ev, writable: [usar, welfare, akl] })).toEqual({ state: 'choose', options: [usar, welfare], reason: 'event-none-active' });
    });
    it('makes the user choose when the active Data Sync is not one of the Event\'s, and never files it there', () => {
        expect(resolveFiling({ event: event(usar, welfare), writable: [usar, welfare, akl], active: 'cccc' })).toEqual({ state: 'choose', options: [usar, welfare], reason: 'active-not-in-event' });
    });
    it('files in the one the user chose among the Event\'s, and ignores a choice that is not one of them', () => {
        expect(resolveFiling({ event: event(usar, welfare), writable: [usar, welfare, akl], picked: 'aaaa' })).toEqual({ state: 'ready', mission: 'aaaa', active: false });
        expect(resolveFiling({ event: event(usar, welfare), writable: [usar, welfare, akl], picked: 'cccc' }).state).toBe('choose');
    });
    it('says an Event has no Data Sync, and that the user cannot add to any of the ones it has', () => {
        expect(resolveFiling({ event: event(), writable: [usar], active: 'aaaa' })).toEqual({ state: 'event-no-sync' });
        expect(resolveFiling({ event: event(usar), writable: [akl], active: 'cccc' })).toEqual({ state: 'event-no-access' });
    });
});

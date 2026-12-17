import type { EventMission } from './event-reports.ts';
/**
 * Which reports the list shows: everything the device holds (as the list always did), the Data Syncs of one Event, or Data
 * Syncs picked one by one. Kept on this device
 */
export type Source =
    | { kind: 'all' }
    | { kind: 'event'; id: string }
    | { kind: 'syncs'; guids: string[] };
/** An Event as the picker offers it */
export interface EventChoice {
    id: string;
    name: string;
    active: boolean;
    missions: EventMission[];
}
/** The Data Syncs a source stands for, and how to name it */
export interface Scope {
    label: string;
    missions: EventMission[];
}
export const ALL: Source = { kind: 'all' };
/** A value read back from the device is trusted no further than its shape */
export function sanitizeSource(value: unknown): Source {
    const v = value as { kind?: unknown; id?: unknown; guids?: unknown } | null | undefined;
    if (v?.kind === 'event' && typeof v.id === 'string' && v.id) return { kind: 'event', id: v.id };
    if (v?.kind === 'syncs' && Array.isArray(v.guids)) {
        const guids = v.guids.filter((g): g is string => typeof g === 'string' && g.length > 0);
        if (guids.length) return { kind: 'syncs', guids: [...new Set(guids)] };
    }
    return ALL;
}
/**
 * The Data Syncs of a source. `scope` is undefined for everything on the map, and for an Event that is not (or no longer) there,
 * which `missing` says, so the list can tell the user instead of showing an empty list
 */
export function resolveSource(source: Source, events: readonly EventChoice[], subscribed: readonly EventMission[]): { scope?: Scope; missing?: boolean } {
    if (source.kind === 'event') {
        const event = events.find((e) => e.id === source.id);
        if (!event) return { missing: true };
        return { scope: { label: `Event: ${event.name}`, missions: event.missions } };
    }
    if (source.kind === 'syncs') {
        const missions = source.guids.map((guid) => subscribed.find((m) => m.guid === guid) ?? { guid, name: guid });
        return { scope: { label: `${missions.length === 1 ? 'Data Sync' : 'Data Syncs'}: ${missions.map((m) => m.name).join(', ')}`, missions } };
    }
    return {};
}

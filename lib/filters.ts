import type { WaspObject } from './schema.ts';

/**
 * The filters of ATAK's WASP plugin, with the same meaning. Several can be on at once:
 *
 * - the type filters (live victims, victim fatalities, hazards, structures, vehicles, shelters) are alternatives, so an object
 *   is listed when it matches any of the ones that are on;
 * - unresolved requests and my markers narrow the list, so an object has to match each of the ones that are on.
 */
export type FilterKey = 'unresolved' | 'live' | 'fatalities' | 'hazards' | 'structures' | 'vehicles' | 'shelters' | 'mine';

export interface FilterDef {
    key: FilterKey;
    label: string;
    /** Narrows the list. Otherwise it is one of the alternative types */
    narrows: boolean;
}

/** In the order ATAK lists them */
export const FILTERS: readonly FilterDef[] = [
    { key: 'unresolved', label: 'Unresolved Requests', narrows: true },
    { key: 'live', label: 'Live Victims', narrows: false },
    { key: 'fatalities', label: 'Victim Fatalities', narrows: false },
    { key: 'hazards', label: 'Hazards', narrows: false },
    { key: 'structures', label: 'Structures', narrows: false },
    { key: 'vehicles', label: 'Vehicles', narrows: false },
    { key: 'shelters', label: 'Shelters', narrows: false },
    { key: 'mine', label: 'My Markers', narrows: true },
];

/** ATAK counts a potentially fatal victim as live as well as a fatality, until the death is confirmed */
const LIVE = ['POTENTIAL', 'CONFIRMED', 'FATAL_POTENTIAL'];
const FATAL = ['FATAL_POTENTIAL', 'FATAL_CONFIRMED'];

/**
 * A victim object is in one of the states. A structure, vehicle, shelter or other object has none, and is counted by the
 * victims and casualties it reports instead
 */
function hasVictimState(wasp: WaspObject, states: string[]): boolean {
    // A victim object's own state is kept on `subject`, not in `fields`
    if (wasp.kind === 'victim') return !!wasp.subject?.state && states.includes(wasp.subject.state);
    if (!wasp.counts) return false;

    return (states.includes('POTENTIAL') && wasp.counts.potentialVictims > 0)
        || (states.includes('CONFIRMED') && wasp.counts.confirmedVictims > 0)
        || (states.includes('FATAL_POTENTIAL') && wasp.counts.potentialCasualties > 0)
        || (states.includes('FATAL_CONFIRMED') && wasp.counts.confirmedCasualties > 0);
}

/**
 * What the number on a filter button counts: reports, not victims or requests. A report with three open requests is one report
 * for Unresolved Requests, which is why it is not the number of open requests of the summary
 */
const HINTS: Record<FilterKey, string> = {
    unresolved: 'with an unresolved request',
    live: 'with live victims',
    fatalities: 'with victim fatalities',
    hazards: 'with a hazard',
    structures: 'that are structures',
    vehicles: 'that are vehicles',
    shelters: 'that are shelters',
    mine: 'that are yours',
};
export function filterHint(key: FilterKey, count: number): string {
    return `${count} ${count === 1 ? 'report' : 'reports'} ${HINTS[key]}`;
}
/** Requests that nobody has resolved, on the object and on the victims inside it */
export function openRequests(wasp: WaspObject): number {
    const all = [...wasp.requests, ...wasp.victims.flatMap((v) => v.requests)];
    return all.filter((r) => !r.resolved).length;
}

/** The object is a hazard, or it records one in its hazards field, which ATAK shows but does not filter on */
export function hasHazard(wasp: WaspObject): boolean {
    return wasp.kind === 'hazard' || !!wasp.hazards;
}

/**
 * The signed-in user, for My Markers. ATAK compares the device uid that created an object, and any victim inside it, with
 * its own. A web user has no device uid, so the uids are learned: any uid that created an object under the user's
 * callsign is taken to be theirs. A victim records only a uid, so one made on a device that created no other object here
 * under that callsign is not found.
 */
export interface Me {
    callsign?: string;
    uids: ReadonlySet<string>;
}

export function whoAmI(callsign: string | undefined, all: readonly WaspObject[]): Me {
    const uids = new Set<string>();
    if (callsign) {
        for (const wasp of all) {
            if (wasp.creatorUid && wasp.creatorCallsign?.toLowerCase() === callsign.toLowerCase()) uids.add(wasp.creatorUid);
        }
    }
    return { callsign, uids };
}

function isMine(wasp: WaspObject, me?: Me): boolean {
    if (!me?.callsign) return false;
    if (wasp.creatorCallsign?.toLowerCase() === me.callsign.toLowerCase()) return true;
    if (wasp.creatorUid && me.uids.has(wasp.creatorUid)) return true;
    return [...wasp.victims, ...(wasp.subject ? [wasp.subject] : [])].some((v) => !!v.creatorUid && me.uids.has(v.creatorUid));
}

/** Whether one filter accepts the object */
export function matches(key: FilterKey, wasp: WaspObject, me?: Me): boolean {
    switch (key) {
        case 'unresolved': return openRequests(wasp) > 0;
        case 'live': return hasVictimState(wasp, LIVE);
        case 'fatalities': return hasVictimState(wasp, FATAL);
        case 'hazards': return hasHazard(wasp);
        case 'structures': return wasp.kind === 'structure';
        case 'vehicles': return wasp.kind === 'vehicle';
        case 'shelters': return wasp.kind === 'shelter';
        case 'mine': return isMine(wasp, me);
    }
}

/** Whether the object passes every filter that is on. With none on, everything does */
export function passes(selected: ReadonlySet<FilterKey>, wasp: WaspObject, me?: Me): boolean {
    const on = FILTERS.filter((f) => selected.has(f.key));
    const types = on.filter((f) => !f.narrows);
    const narrowing = on.filter((f) => f.narrows);

    if (types.length && !types.some((f) => matches(f.key, wasp, me))) return false;
    return narrowing.every((f) => matches(f.key, wasp, me));
}

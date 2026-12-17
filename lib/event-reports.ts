import { openRequests } from './filters.ts';
import type { WaspRow } from './state.ts';
import type { WaspObject } from './schema.ts';
/**
 * The WASP reports of a set of Data Syncs, most often the Data Syncs of an Event, as one picture (merged) or by Data Sync.
 * Nothing here knows where the reports were read from, so the tab, the card row and the list share it
 */
/** A Data Sync of an Event, as CloudTAK gives it to the plugin */
export interface EventMission {
    guid: string;
    name: string;
}
/**
 * - `loading`: it has not been read yet, so nothing is known of it. It is not zero either
 * - `ok`: its reports were read
 * - `hidden`: the user may not read it (not in its channels) or it is gone, so its reports are not known. It is never zero
 * - `error`: it could not be read now (server or network), which is not the same as nothing in it
 */
export type GroupState = 'loading' | 'ok' | 'hidden' | 'error';
/** The reports of one Data Sync */
export interface Group {
    guid: string;
    name: string;
    state: GroupState;
    rows: WaspRow[];
    /** Why a group is `error` */
    message?: string;
    /** The reports were read from the local features, so they can be changed here. Reports read over the API cannot */
    local?: boolean;
}
/** A report of a merged view, with every Data Sync that holds it */
export interface MergedRow {
    row: WaspRow;
    /** GUIDs of the Data Syncs that hold the report, the one of `row` first */
    missions: string[];
}
/** The Data Syncs of an Event. A CloudTAK that does not pass them gives an Event with none */
export function missionsOf(event: { missions?: ReadonlyArray<{ guid?: unknown; name?: unknown }> } | undefined): EventMission[] {
    const out: EventMission[] = [];
    for (const m of event?.missions ?? []) {
        if (typeof m?.guid !== 'string' || !m.guid || out.some((o) => o.guid === m.guid)) continue;
        out.push({ guid: m.guid, name: typeof m.name === 'string' && m.name ? m.name : m.guid });
    }
    return out;
}
const time = (row: WaspRow): number => row.wasp.updated?.getTime() ?? 0;
/**
 * The reports of the Data Syncs that were read, each once. A report that is in two Data Syncs is one report: the copy
 * changed most recently is kept, and the first Data Sync on a tie. Two reports with the same WASP ID but different UIDs
 * are two reports. Newest first
 */
export function mergeGroups(groups: readonly Group[]): MergedRow[] {
    const byId = new Map<string, MergedRow>();
    for (const group of groups) {
        if (group.state !== 'ok') continue;
        for (const row of group.rows) {
            const have = byId.get(row.id);
            if (!have) {
                byId.set(row.id, { row, missions: [group.guid] });
                continue;
            }
            if (!have.missions.includes(group.guid)) have.missions.push(group.guid);
            if (time(row) > time(have.row)) have.row = row;
        }
    }
    return [...byId.values()].sort((a, b) => time(b.row) - time(a.row));
}
/** What the summary of a set of reports says */
export interface Summary {
    reports: number;
    structures: number;
    /** Structures by damage level, `NONE` when the report has none */
    damage: Record<string, number>;
    /** Victims who are alive, as ATAK counts them: a potentially fatal victim is live until the death is confirmed */
    liveVictims: number;
    /** Victims who died or may have died */
    fatalities: number;
    openRequests: number;
    closedRequests: number;
    /** How many reports hold the open requests, which is what the Unresolved Requests filter counts */
    reportsWithOpenRequests: number;
    /** How many reports hold live victims, which is what the Live Victims filter counts */
    reportsWithLiveVictims: number;
}
const LIVE = ['POTENTIAL', 'CONFIRMED', 'FATAL_POTENTIAL'];
const FATAL = ['FATAL_POTENTIAL', 'FATAL_CONFIRMED'];
function requestsOf(wasp: WaspObject): number {
    return wasp.requests.length + wasp.victims.reduce((n, v) => n + v.requests.length, 0);
}
/**
 * The counts of a set of reports. A victim report is one victim. Any other report (structure, vehicle, shelter...) is
 * counted by the victims and casualties it records, which ATAK tallies from the victims inside it, so a victim is not
 * counted twice
 */
export function summarise(rows: readonly WaspRow[]): Summary {
    const sum: Summary = { reports: rows.length, structures: 0, damage: {}, liveVictims: 0, fatalities: 0, openRequests: 0, closedRequests: 0, reportsWithOpenRequests: 0, reportsWithLiveVictims: 0 };
    for (const { wasp } of rows) {
        if (wasp.kind === 'structure') {
            sum.structures++;
            const level = wasp.fields.damageLevel ?? 'NONE';
            sum.damage[level] = (sum.damage[level] ?? 0) + 1;
        }
        let live = 0;
        if (wasp.kind === 'victim') {
            const state = wasp.subject?.state;
            if (state && LIVE.includes(state)) live = 1;
            if (state && FATAL.includes(state)) sum.fatalities++;
        } else if (wasp.counts) {
            live = wasp.counts.confirmedVictims + wasp.counts.potentialVictims;
            sum.fatalities += wasp.counts.confirmedCasualties + wasp.counts.potentialCasualties;
        }
        sum.liveVictims += live;
        if (live > 0) sum.reportsWithLiveVictims++;
        const open = openRequests(wasp);
        sum.openRequests += open;
        if (open > 0) sum.reportsWithOpenRequests++;
        sum.closedRequests += requestsOf(wasp) - open;
    }
    return sum;
}
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** The line on the card of an Event: `12 structures · 3 live victims · 2 open requests`. A part that is 0 is left out */
export function summaryLine(sum: Summary): string {
    const parts: string[] = [];
    if (sum.structures) parts.push(count(sum.structures, 'structure', 'structures'));
    if (sum.liveVictims) parts.push(count(sum.liveVictims, 'live victim', 'live victims'));
    if (sum.openRequests) parts.push(count(sum.openRequests, 'open request', 'open requests'));
    if (!parts.length && sum.reports) parts.push(count(sum.reports, 'report', 'reports'));
    return parts.join(' · ');
}
/** How many of the Data Syncs could not be read, for the line that says so instead of showing zeros */
export function unreadable(groups: readonly Group[]): { hidden: number; error: number; loading: number; total: number } {
    return {
        loading: groups.filter((g) => g.state === 'loading').length,
        hidden: groups.filter((g) => g.state === 'hidden').length,
        error: groups.filter((g) => g.state === 'error').length,
        total: groups.length,
    };
}

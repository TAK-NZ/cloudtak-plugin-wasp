import { humanise } from './labels.ts';
import type { WaspObject } from './schema.ts';
/** A request of a report, or of a victim in it, as a list shows it */
export interface ListedRequest {
    /** The UID that tells a request of the report from the others, which resolving it needs */
    uid?: string;
    /** When it was asked for */
    requested?: Date;
    /** What the request says first: the need, else the notes, else the word `Request` */
    title: string;
    /** The notes, when the need is what the title says */
    detail?: string;
    /** The victim it is for, when it is on a victim inside the report */
    from?: string;
    resolved: boolean;
}
/**
 * The requests of a report: its own, then those of the victims in it, as the report's page lists them. A request is resolved
 * when it has a time of resolution
 */
export function listRequests(wasp: WaspObject): ListedRequest[] {
    const list = (requests: WaspObject['requests'], from?: string): ListedRequest[] => requests.map((r) => ({
        uid: r.uid,
        requested: r.requested,
        title: r.need || r.notes || 'Request',
        detail: r.need && r.notes ? r.notes : undefined,
        from,
        resolved: !!r.resolved,
    }));
    return [
        ...list(wasp.requests),
        ...wasp.victims.flatMap((v) => list(v.requests, v.callsign || humanise(v.state) || 'Victim')),
    ];
}
/** The requests that nobody has resolved */
export const openRequestList = (wasp: WaspObject): ListedRequest[] => listRequests(wasp).filter((r) => !r.resolved);
/** A request of the reports of an Event, with the report it is on */
export interface EventRequest extends ListedRequest {
    /** The ID of the report and its callsign */
    reportId: string;
    callsign: string;
    /** The Data Sync that holds the report, the first of them when it is in several */
    mission?: string;
}
/**
 * Every request of a set of reports, the ones nobody has resolved first and the one that has waited longest at the top, then
 * the resolved ones, the latest resolved first
 */
export function eventRequests(rows: ReadonlyArray<{ id: string; callsign: string; mission?: string; wasp: WaspObject }>): EventRequest[] {
    const all = rows.flatMap((row) => listRequests(row.wasp).map((r): EventRequest => ({ ...r, reportId: row.id, callsign: row.callsign, mission: row.mission })));
    const when = (r: EventRequest): number => r.requested?.getTime() ?? 0;
    return [
        ...all.filter((r) => !r.resolved).sort((a, b) => when(a) - when(b)),
        ...all.filter((r) => r.resolved).sort((a, b) => when(b) - when(a)),
    ];
}

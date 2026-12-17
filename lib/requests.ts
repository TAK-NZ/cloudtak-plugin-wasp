import { humanise } from './labels.ts';
import type { WaspObject } from './schema.ts';
/** A request of a report, or of a victim in it, as a list shows it */
export interface ListedRequest {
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

import { atakAgo } from './labels.ts';
import type { WaspObject, WaspSearch } from './schema.ts';

/** ATAK's colours for the search status line */
export const SEARCH_BLUE = '#33b4e4';
export const SEARCH_GREY = '#787878';

/** ATAK marks a structure by its latest search, which is the last one listed */
export function latestSearch(wasp: WaspObject): WaspSearch | undefined {
    return wasp.searches.at(-1);
}

/**
 * The line ATAK shows under a structure's name. A search that has ended says when, one still going says when it started,
 * and a structure nobody has entered says so in grey. Only a structure has searches
 */
export function searchStatus(wasp: WaspObject, now = Date.now()): { text: string; colour: string } | undefined {
    if (wasp.kind !== 'structure') return undefined;
    const search = latestSearch(wasp);
    if (!search) return { text: 'Search Status: Not Yet Started', colour: SEARCH_GREY };
    if (search.status === 'NOT_SET') return { text: 'Search Status: Not Started Yet', colour: SEARCH_BLUE };
    const ended = search.status === 'COMPLETE' || search.status === 'PARTIAL';
    const when = atakAgo(ended ? search.ended : search.started, now);
    return { text: `Search Status: ${ended ? 'Ended' : 'Started'}${when ? ` ${when}` : ''}`, colour: SEARCH_BLUE };
}

/** Victims ATAK counts as living: the entered count and those marked potential or confirmed, and those sheltering in place */
export function livingCount(wasp: WaspObject): number {
    const c = wasp.counts;
    if (!c) return 0;
    const sheltered = wasp.victims.filter((v) => v.state === 'RESCUED' && v.rescue === 'SHELTER').length;
    return c.potentialVictims + c.confirmedVictims + sheltered;
}

export function deadCount(wasp: WaspObject): number {
    const c = wasp.counts;
    return c ? c.potentialCasualties + c.confirmedCasualties : 0;
}

import { KINDS } from './schema.ts';
import type { WaspCounts, WaspFloor, WaspKind, WaspRequest, WaspResult, WaspSearch, WaspVictim } from './schema.ts';

type Rec = Record<string, unknown>;

/** The version of the WASP detail this reads. ATAK refuses any other */
export const SUPPORTED_VERSION = '3';

/** Where the WASP plugin turns line breaks in notes into plain text */
const NEW_LINE = 'NEW_LINE';

function isRec(v: unknown): v is Rec {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** node-cot gives a single child as an object and repeated children as an array */
function toArray(v: unknown): unknown[] {
    if (v === undefined || v === null) return [];
    return Array.isArray(v) ? v : [v];
}

function attrsOf(el: unknown): Rec {
    return isRec(el) && isRec(el._attributes) ? el._attributes : {};
}

/** WASP writes `String.valueOf(value)`, so a missing value arrives as the text `null` */
function str(v: unknown): string | undefined {
    if (v === undefined || v === null) return undefined;
    const s = String(v);
    return s === '' || s === 'null' ? undefined : s;
}

function num(v: unknown): number | undefined {
    const s = str(v);
    if (s === undefined) return undefined;
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
}

/** node-cot turns `true` and `false` into booleans, the plugin accepts both forms */
function bool(v: unknown): boolean | undefined {
    if (typeof v === 'boolean') return v;
    const s = str(v);
    return s === undefined ? undefined : s.toLowerCase() === 'true';
}

function time(v: unknown): Date | undefined {
    const n = num(v);
    // 0 is how an unset time is written
    return n && n > 0 ? new Date(n) : undefined;
}

function notes(v: unknown): string | undefined {
    const s = str(v);
    return s === undefined ? undefined : s.split(NEW_LINE).join('\n');
}

/** The list wrapper `<xs>` holds one element per item, named by dropping the last letter */
function items(parent: Rec, wrapper: string, ...names: string[]): Rec[] {
    const inner = parent[wrapper];
    if (!isRec(inner)) return [];
    return names.flatMap((name) => toArray(inner[name])).filter(isRec);
}

function counts(a: Rec): WaspCounts | undefined {
    if (['confirmedVictimCount', 'potentialVictimCount', 'confirmedCasualtiesCount', 'potentialCasualtiesCount'].every((k) => a[k] === undefined)) {
        return undefined;
    }

    return {
        confirmedVictims: num(a.confirmedVictimCount) ?? 0,
        potentialVictims: num(a.potentialVictimCount) ?? 0,
        confirmedCasualties: num(a.confirmedCasualtiesCount) ?? 0,
        potentialCasualties: num(a.potentialCasualtiesCount) ?? 0,
    };
}

/**
 * ATAK tallies confirmed victims, potential casualties and confirmed casualties from the victims inside the object when it
 * reads them, and writes the stored attributes as 0. Only the potential victim count is a stored value, so the
 * attributes are used as they are only when the object has no victims inside.
 *
 * The potential victim count is a number a person enters. ATAK's dashboard adds the victims inside that are marked
 * potential to it, and the filters do not. The plugin follows the dashboard, so what the list shows and what a filter
 * accepts agree.
 */
function tally(stored: WaspCounts | undefined, victims: WaspVictim[]): WaspCounts | undefined {
    if (!stored || !victims.length) return stored;
    const inState = (state: string) => victims.filter((v) => v.state === state).length;
    return {
        confirmedVictims: inState('CONFIRMED'),
        potentialVictims: stored.potentialVictims + inState('POTENTIAL'),
        confirmedCasualties: inState('FATAL_CONFIRMED'),
        potentialCasualties: inState('FATAL_POTENTIAL'),
    };
}

/** A victim object's own attributes, shown through `subject` so the name setting applies */
const PERSON = new Set(['victimState', 'triageState', 'movementStatus', 'victimRescueState', 'newRescueLocation', 'sex', 'age', 'first', 'last', 'barcodeId']);

const COMMON = new Set([
    'uid', 'callsign', 'callsignId', 'createdOffline', 'creatorUid', 'lastUpdateCallsign', 'lastUpdateMillis', 'lat', 'lon', 'notes', 'hazards',
    'confirmedVictimCount', 'potentialVictimCount', 'confirmedCasualtiesCount', 'potentialCasualtiesCount',
]);

function request(el: Rec): WaspRequest {
    const a = attrsOf(el);
    return { uid: str(a.uid), need: str(a.requestNeed), resolvedBy: str(a.team), notes: notes(a.notes), requested: time(a.requestTime), resolved: time(a.resolvedTime) };
}

function search(el: Rec): WaspSearch {
    const a = attrsOf(el);
    return { status: str(a.searchStatus), team: str(a.byTeam), started: time(a.startTime), ended: time(a.endTime), completedAreas: str(a.completedAreas) };
}

function floor(el: Rec): WaspFloor {
    const a = attrsOf(el);
    return { level: num(a.level), name: str(a.name) ?? '', aboveGround: bool(a.aboveGround) ?? true };
}

function victim(el: Rec): WaspVictim {
    const a = attrsOf(el);
    return {
        uid: str(a.uid),
        state: str(a.victimState),
        triage: str(a.triageState),
        movement: str(a.movementStatus),
        rescue: str(a.victimRescueState),
        age: str(a.age),
        sex: str(a.sex),
        first: str(a.first),
        last: str(a.last),
        barcode: str(a.barcodeId),
        rescueLocation: str(a.newRescueLocation),
        creatorUid: str(a.creatorUid),
        updated: time(a.lastUpdateMillis),
        callsign: str(a.callsign),
        notes: notes(a.notes),
        requests: items(el, 'requests', 'request').map(request),
    };
}

/** Who created the marker: the callsign on its own `p-p` link, else the creator CloudTAK recorded */
function creatorCallsign(properties: Rec): string | undefined {
    for (const link of toArray(properties.links)) {
        if (isRec(link) && link.relation === 'p-p' && str(link.parent_callsign)) return str(link.parent_callsign);
    }

    return isRec(properties.creator) ? str(properties.creator.callsign) : undefined;
}

/**
 * Read the `<wasp>` detail that CloudTAK carries as `properties.extensions.wasp`
 *
 * Returns null when the feature has none, and never throws: a malformed element gives a partial
 * result with `warnings`.
 */
export function parseWasp(properties: unknown): WaspResult | null {
    if (!isRec(properties) || !isRec(properties.extensions)) return null;
    const wasp = properties.extensions.wasp;
    if (!isRec(wasp)) return null;

    const version = str(attrsOf(wasp).version);
    if (version !== SUPPORTED_VERSION) return { unsupportedVersion: version ?? 'missing' };

    const kind = KINDS.find((k) => isRec(wasp[k]));
    const warnings: string[] = [];
    if (!kind) {
        warnings.push('No known WASP object in the detail');
    }

    const el = kind ? wasp[kind] as Rec : {};
    const a = attrsOf(el);

    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(a)) {
        const s = str(value);
        if (!COMMON.has(key) && !(kind === 'victim' && PERSON.has(key)) && s !== undefined) fields[key] = s;
    }

    // WASP has written `NONE`, the original request listed `NO`
    if (fields.damageLevel === 'NO') fields.damageLevel = 'NONE';

    const victims = items(el, 'victims', 'victim').map(victim);
    const entry = isRec(el.structureEntry) ? attrsOf(el.structureEntry) : undefined;

    return {
        kind: (kind ?? 'other') as WaspKind,
        uid: str(a.uid),
        callsign: str(a.callsign),
        notes: notes(a.notes),
        hazards: str(a.hazards),
        updated: time(a.lastUpdateMillis),
        updatedBy: str(a.lastUpdateCallsign),
        creatorCallsign: creatorCallsign(properties),
        creatorUid: str(a.creatorUid),
        createdOffline: bool(a.createdOffline),
        counts: tally(counts(a), victims),
        fields,
        requests: items(el, 'requests', 'request').map(request),
        // The serializer drops the last letter of the list name, which would give `searche`
        searches: items(el, 'searches', 'searche', 'search').map(search),
        floors: items(el, 'structureFloors', 'structureFloor').map(floor).sort((x, y) => Number(y.aboveGround) - Number(x.aboveGround) || (x.level ?? 0) - (y.level ?? 0)),
        entry: entry ? { level: num(entry.level), wall: str(entry.wall) } : undefined,
        victims,
        subject: kind === 'victim' ? victim(el) : undefined,
        warnings,
    };
}

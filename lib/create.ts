import { itemIconName } from './palette.ts';
import { useCallsignName } from './settings.ts';
import { MAX_BULK, VICTIM_PREFIX, victimElement } from './victims.ts';
import { OTHER_KINDS } from './other-kinds.ts';
import { EditError, newUid, toWire } from './wire.ts';
export { VICTIM_PREFIX };
import type { PaletteItem } from './palette.ts';
import type { WaspObject } from './schema.ts';

/**
 * Making a new WASP object, as ATAK's palette makes one. It is the properties of the marker: its CoT type, callsign, icon and
 * the `<wasp>` element, which the host merges into the marker the user dropped.
 *
 * Every attribute a kind carries is set, to the values ATAK gives a new object, so ATAK accepts it as one of its own. They
 * are the values of the objects ATAK made on the Test server.
 */
type Rec = Record<string, unknown>;

export interface Creator {
    uid: string;
    callsign: string;
}

/** Where the object goes and who makes it. `existing` is every WASP object on the map, to number the new one after */
export interface NewObjectContext {
    /** The uid of the marker, which the object is known by */
    uid: string;
    /** [longitude, latitude] */
    position: [number, number];
    creator: Creator;
    existing: readonly WaspObject[];
    now?: number;
    /** What the quick edit set, if the user was asked */
    details?: PlacementDetails;
}

const COT_TYPES: Record<string, string> = {
    structure: 'a-f-G-wasp-struct',
    shelter: 'a-f-G-wasp-shelter',
    victim: 'a-f-G-wasp-vic',
    vehicle: 'a-f-G-E-V-wasp-veh',
    hazard: 'a-f-G-wasp-haz',
    extra: 'a-f-G-wasp-extra',
    helicopter: 'a-f-G-wasp-helicopter',
    flood: 'a-f-G-wasp-flood',
    targeted_search: 'a-f-G-wasp-targeted-search',
};

const DAMAGE_PREFIX: Record<string, string> = { NONE: 'NDS', LIGHT: 'LDS', HEAVY: 'HDS', DESTROYED: 'TDS' };

/** The longest the name part of a callsign is, so the label on a map stays readable */
export const MAX_NAME = 16;

/**
 * The name that makes an ID this user's: their own callsign, with anything but letters, digits and hyphens turned into a
 * hyphen. ATAK takes a dot out of the ID prefix when it renames an object, so a dot would not survive. `TEAM-A.User` is
 * `TEAM-A-User`. A name the user chose in the settings is used instead of their callsign
 */
export function callsignName(callsign: string | undefined, override: string = useCallsignName().value): string {
    const cleaned = (override.trim() || callsign || '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
    return (cleaned || 'CloudTAK').slice(0, MAX_NAME).replace(/-+$/g, '') || 'CloudTAK';
}

/** The code the callsign of a kind of object starts with: `NDS` for a structure with no damage, `PV` for a potential victim */
export function typePrefix(item: PaletteItem): string {
    switch (item.kind) {
        case 'structure': return DAMAGE_PREFIX[item.damageLevel ?? 'NONE'];
        case 'shelter': return 'SIP';
        case 'victim': return VICTIM_PREFIX[item.state ?? 'POTENTIAL'];
        case 'vehicle': return 'VEH';
        case 'hazard': return 'HAZ';
        // XT.24 for the extra of type 24
        case 'extra': return `XT.${(item.type ?? 'TYPE_21').replace('TYPE_', '')}`;
        case 'helicopter': return 'HELI';
        case 'flood': return 'FL';
        case 'targeted_search': return 'TS';
        case 'other': return item.prefix ?? 'OTH';
    }
}

/** Whether two objects count their IDs together. ATAK numbers each kind of object on its own, and each `other` kind on its own */
function sameCounter(object: WaspObject, item: PaletteItem): boolean {
    if (object.kind !== item.kind) return false;
    return item.kind !== 'other' || object.fields.yamlCotType === item.cotType;
}

/**
 * The next number for this user's objects of a kind: one more than the highest one in use under their name. Reading what is
 * on the map means it carries on from where they left off, on any device. The digits of the number must not appear in the
 * name, because ATAK removes them from the callsign when it works out the prefix again
 */
export function nextId(item: PaletteItem, name: string, existing: readonly WaspObject[]): string {
    let highest = 0;
    for (const object of existing) {
        if (!object.callsign || !sameCounter(object, item)) continue;
        const parts = object.callsign.split('.');
        if (parts.length < 3 || parts[parts.length - 2] !== name) continue;
        const n = Number(parts[parts.length - 1]);
        if (Number.isInteger(n) && n > highest) highest = n;
    }
    let n = highest + 1;
    let id = String(n).padStart(3, '0');
    while (name.includes(id)) {
        n += 1;
        id = String(n).padStart(3, '0');
    }
    return id;
}

/**
 * The next numbers for victims of this user's: ATAK numbers the victims on their own, whatever their state and wherever they
 * are, inside a structure or as a marker of their own. As for any ID the digits must not appear in the name
 */
export function nextVictimIds(name: string, existing: readonly WaspObject[], count: number): string[] {
    let highest = 0;
    const callsigns = existing.flatMap((o) => [...(o.kind === 'victim' ? [o.callsign] : []), ...o.victims.map((v) => v.callsign)]);
    for (const callsign of callsigns) {
        const parts = callsign?.split('.') ?? [];
        if (parts.length < 3 || parts[parts.length - 2] !== name) continue;
        const n = Number(parts[parts.length - 1]);
        if (Number.isInteger(n) && n > highest) highest = n;
    }
    const ids: string[] = [];
    let n = highest;
    while (ids.length < count) {
        n += 1;
        const id = String(n).padStart(3, '0');
        if (!name.includes(id)) ids.push(id);
    }
    return ids;
}
/**
 * What ATAK's quick edit panel sets while a marker is placed: the notes and hazards, the choice that belongs to the kind of
 * marker, and how many victims there are. Everything is optional, and a marker with none of it is the marker as the palette
 * has it
 */
export interface PlacementDetails {
    notes?: string;
    hazards?: string;
    /** A structure's building type and construction type */
    structureType?: string;
    constructionType?: string;
    vehicleType?: string;
    shelterState?: string;
    hazardType?: string;
    /** An other marker's state in its workflow */
    cotType?: string;
    /** What is known of a victim marker. The state is the one the palette gave it */
    victim?: { movement: string; age: string; sex: string; triage: string };
    /** Victims in the object: the potential ones are a number, the others are records */
    counts?: { potential: number; confirmed: number; fatalPotential: number; fatalConfirmed: number };
}
/** The palette entry with the choices of the quick edit put in, so the callsign code and the icon follow them */
function withDetails(item: PaletteItem, details: PlacementDetails): PaletteItem {
    switch (item.kind) {
        case 'structure': return details.structureType ? { ...item, type: details.structureType } : item;
        case 'vehicle': return details.vehicleType ? { ...item, type: details.vehicleType } : item;
        case 'hazard': return details.hazardType ? { ...item, type: details.hazardType } : item;
        case 'shelter': return details.shelterState ? { ...item, state: details.shelterState } : item;
        case 'other': {
            const kind = details.cotType ? OTHER_KINDS[details.cotType] : undefined;
            return kind && details.cotType ? { ...item, cotType: details.cotType, prefix: kind.prefix ?? item.prefix } : item;
        }
        default: return item;
    }
}
/** The attributes of the kind of object, apart from the ones every object has */
function kindAttributes(item: PaletteItem): { element: string; attributes: Rec } {
    const counts = { confirmedCasualtiesCount: '0', confirmedVictimCount: '0', potentialCasualtiesCount: '0', potentialVictimCount: '0' };
    switch (item.kind) {
        case 'structure':
            return { element: 'structure', attributes: { ...counts, constructionType: 'NOT_SET', damageLevel: item.damageLevel ?? 'NONE', hazards: '', type: item.type === 'RESIDENTIAL_MULTI' ? 'RESIDENTIAL_MULTI' : 'NOT_SET' } };
        case 'shelter':
            return { element: 'shelter', attributes: { ...counts, healthState: item.state ?? 'UNKNOWN' } };
        case 'victim':
            return {
                element: 'victim',
                attributes: {
                    age: 'UNKNOWN', barcodeId: '', first: '', last: '', movementStatus: 'UNKNOWN', newRescueLocation: '', sex: 'UNKNOWN',
                    triageState: 'UNKNOWN', victimRescueState: 'EMPTY', victimState: item.state ?? 'POTENTIAL',
                },
            };
        case 'vehicle':
            return { element: 'vehicle', attributes: { ...counts, characteristics: '', damage: '', hazards: '', license: '', make: '', model: '', vehicleType: item.type ?? 'NOT_SET', year: '' } };
        case 'hazard':
            return { element: 'hazard', attributes: { hazardType: item.type ?? 'GENERIC' } };
        case 'extra':
            return { element: 'extra', attributes: { type: item.type ?? 'TYPE_21' } };
        // These three have only what every object has, and requests
        case 'helicopter':
            return { element: 'helicopter', attributes: {} };
        case 'flood':
            return { element: 'flood', attributes: {} };
        case 'targeted_search':
            return { element: 'targeted_search', attributes: {} };
        case 'other':
            return { element: 'other', attributes: { ...counts, hazards: '', subtype: 'null', yamlCotType: item.cotType ?? '' } };
    }
}

/** What to merge over the marker the user dropped: its type, callsign, icon, times and the `<wasp>` element */
export function newObject(palette: PaletteItem, context: NewObjectContext): Rec {
    const details = context.details ?? {};
    const item = withDetails(palette, details);
    const now = context.now ?? Date.now();
    const name = callsignName(context.creator.callsign);
    const id = nextId(item, name, context.existing);
    const callsign = `${typePrefix(item)}.${name}.${id}`;
    const { element, attributes } = kindAttributes(item);
    const [lon, lat] = context.position;
    if (details.notes && details.notes.length > 4000) throw new EditError('The notes are too long');
    if (details.hazards !== undefined && 'hazards' in attributes) attributes.hazards = details.hazards.trim();
    if (details.constructionType && item.kind === 'structure') attributes.constructionType = details.constructionType;
    if (details.victim && item.kind === 'victim') {
        attributes.movementStatus = details.victim.movement;
        attributes.age = details.victim.age;
        attributes.sex = details.victim.sex;
        attributes.triageState = details.victim.triage;
    }
    // Victims in the object: the potential ones are only a number, the others are records numbered after the user's own
    const counts = details.counts;
    const victimStates = counts
        ? [
            ...Array<string>(counts.confirmed).fill('CONFIRMED'),
            ...Array<string>(counts.fatalPotential).fill('FATAL_POTENTIAL'),
            ...Array<string>(counts.fatalConfirmed).fill('FATAL_CONFIRMED'),
        ]
        : [];
    if (counts && 'potentialVictimCount' in attributes) {
        if (counts.potential + victimStates.length > MAX_BULK) throw new EditError(`Please limit victims to ${MAX_BULK} in all`);
        attributes.potentialVictimCount = String(Math.max(0, counts.potential));
    }
    const victimIds = victimStates.length ? nextVictimIds(name, context.existing, victimStates.length) : [];
    const victims = victimStates.map((state, i) => victimElement(
        { state: state as 'CONFIRMED', movement: 'UNKNOWN', age: 'UNKNOWN', sex: 'UNKNOWN', triage: 'UNKNOWN', notes: '' },
        { name, id: victimIds[i], uid: newUid(), creatorUid: context.creator.uid, by: context.creator.callsign, now, lat, lon },
    ));
    const wasp = {
        _attributes: { version: '3' },
        [element]: {
            _attributes: {
                ...attributes,
                callsign,
                callsignId: id,
                // The ID has the user's own name in it, as ATAK's has its offline prefix
                createdOffline: true,
                creatorUid: context.creator.uid,
                lastUpdateCallsign: context.creator.callsign,
                lastUpdateMillis: String(now),
                lat: String(lat),
                lon: String(lon),
                notes: toWire(details.notes ?? ''),
                uid: context.uid,
            },
            ...(victims.length ? { victims: { victim: victims } } : {}),
        },
    };
    const icon = itemIconName(item);
    const iso = (ms: number) => new Date(ms).toISOString();
    return {
        type: item.kind === 'other' ? `a-f-G-wasp-other-${item.cotType}` : COT_TYPES[item.kind],
        callsign,
        ...(icon ? { icon } : {}),
        time: iso(now),
        start: iso(now),
        // ATAK's objects go stale after a day
        stale: iso(now + 24 * 60 * 60 * 1000),
        extensions: { wasp },
    };
}

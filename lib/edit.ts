import type { PluginAPI } from '@tak-ps/cloudtak';
import { creatorOf, currentFeature, writeFeature } from './host.ts';
import { callsignName, nextVictimIds } from './create.ts';
import { BLANK_VICTIM, MAX_BULK, VICTIM_PREFIX, checkVictim, victimElement } from './victims.ts';
import type { VictimValues } from './victims.ts';
import { EditError, newUid, toWire } from './wire.ts';
import { everyWaspObject } from './state.ts';
import { OTHER_KINDS } from './other-kinds.ts';
import { WASP_ICONSET } from './constants.ts';
import { HAZARD_TYPES, SHELTER_STATES, VEHICLE_TYPES } from './kinds.ts';
import type { Choice } from './kinds.ts';
import { parseWasp } from './parse.ts';
import { KINDS, isUnsupported } from './schema.ts';
import type { WaspObject } from './schema.ts';

/**
 * Changing a WASP object. The change is made on the `<wasp>` element the feature carries, in place and nothing else, so
 * every other value, victim, floor and search goes back out as it came in.
 *
 * ATAK takes a change from the network when the object's `lastUpdateMillis` is newer than its own copy, so every change
 * sets it to now, with `lastUpdateCallsign`. The same is set on a victim when its own data changed.
 */
type Rec = Record<string, unknown>;
/** Kept here for the components that import them from the editing module */
export { BLANK_VICTIM, MAX_BULK, EditError };
export type { VictimValues };

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

/** node-cot gives one child as an object and several as an array */
function list(v: unknown): Rec[] {
    if (Array.isArray(v)) return v.filter(isRec);
    return isRec(v) ? [v] : [];
}

function attrs(el: Rec): Rec {
    if (!isRec(el._attributes)) el._attributes = {};
    return el._attributes as Rec;
}


/** The user's callsign, which ATAK shows as the one who resolved or updated */
export async function callsignOf(api: PluginAPI): Promise<string> {
    try {
        return String((await api.profile.get('tak_callsign')) || 'CloudTAK');
    } catch {
        return 'CloudTAK';
    }
}
/** A marker as it is written: the part of a feature that a change keeps and sends back */
export interface EditableFeature {
    id: string;
    path: string;
    properties: Rec;
    geometry: unknown;
}
type Change = (object: Rec, now: number, by: string, properties: Rec, kind: string) => Rec | void;
/**
 * Make a change on a copy of a marker, which is how every change is made, here or over the API. `change` gets the object's
 * element (`<structure>`, `<vehicle>`...), and returns the victim element it changed, if it changed one. The marker is not
 * touched: the changed copy comes back
 */
export function changeFeature(feature: { id: string; path: string; properties: unknown; geometry: unknown }, change: Change, by: string, now = Date.now()): EditableFeature {
    // Work on a copy, the stored feature is the host's
    const properties = JSON.parse(JSON.stringify(feature.properties)) as Rec;
    const wasp = isRec(properties.extensions) && isRec(properties.extensions.wasp) ? properties.extensions.wasp : undefined;
    const kind = wasp && KINDS.find((k) => isRec(wasp[k]));
    if (!wasp || !kind) throw new EditError('This marker has no WASP report');
    const object = wasp[kind] as Rec;
    const victim = change(object, now, by, properties, kind);
    const a = attrs(object);
    a.lastUpdateMillis = String(now);
    a.lastUpdateCallsign = by;
    if (victim) {
        const v = attrs(victim);
        v.lastUpdateMillis = String(now);
        v.lastUpdateCallsign = by;
    }
    // The event time of the CoT, so the TAK Server and the other clients see this as newer than the last copy
    properties.time = new Date(now).toISOString();
    return { id: feature.id, path: feature.path, properties, geometry: feature.geometry };
}
/** Change one marker of the map and send it */
async function edit(api: PluginAPI, id: string, change: Change): Promise<Rec> {
    const feature = await currentFeature(api, id);
    if (!feature) throw new EditError('This marker is no longer on the map');
    const changed = changeFeature(feature, change, await callsignOf(api));
    await writeFeature(api, { id: changed.id, type: 'Feature', path: changed.path, properties: changed.properties, geometry: changed.geometry });
    return changed.properties;
}
/** What the object reads as after a change, so the page can show it before the stored copy comes back */
function reread(properties: Rec): WaspObject | undefined {
    const parsed = parseWasp(properties);
    return parsed && !isUnsupported(parsed) ? parsed : undefined;
}

/**
 * The icon follows the latest search, as ATAK's `usericon` does: a search that is going, complete or partial has its own,
 * otherwise the damage level's stays. The path is rewritten in the form the feature already has it
 */
const SEARCH_ICONS: Record<string, string> = { INCOMPLETE: 'search_incomplete', COMPLETE: 'search_complete', PARTIAL: 'search_partial' };

function setIconName(properties: Rec, name: string | undefined): void {
    const icon = properties.icon;
    if (typeof icon !== 'string' || !name) return;
    // `<iconset>:WASP Icons/<name>` as CloudTAK stores it, or `<iconset>/WASP Icons/<name>.png` as the TAK Server sends it
    properties.icon = icon.replace(/(WASP Icons\/)[^/.]+(\.png)?$/, `$1${name}$2`);
}

/**
 * Give the marker the icon at this path of the WASP iconset, in the form the marker already has it: `<iconset>:<path>` as
 * CloudTAK stores it, `<iconset>/<path>.png` as the TAK Server sends it. A marker with no icon gets the WASP iconset's
 */
function setIconPath(properties: Rec, path: string): void {
    const icon = properties.icon;
    if (typeof icon === 'string' && icon) {
        const colon = icon.indexOf(':');
        if (colon > 0) {
            properties.icon = `${icon.slice(0, colon)}:${path}`;
            return;
        }
        const slash = icon.indexOf('/');
        if (slash > 0) {
            properties.icon = `${icon.slice(0, slash)}/${path}.png`;
            return;
        }
    }
    properties.icon = `${WASP_ICONSET}:${path}`;
}
function setSearchIcon(properties: Rec, status: string): void {
    setIconName(properties, SEARCH_ICONS[status]);
}

function searches(object: Rec): Rec[] {
    return list(isRec(object.searches) ? object.searches.searche : undefined);
}

/** Go into a structure, which starts a search by the user. ATAK offers it when none is going */
export async function enterSearch(api: PluginAPI, id: string): Promise<WaspObject | undefined> {
    const properties = await edit(api, id, (object, now, by, props) => {
        const all = searches(object);
        if (all.at(-1) && String(attrs(all.at(-1) as Rec).searchStatus) === 'INCOMPLETE') throw new EditError('A search is already going');
        all.push({ _attributes: { startTime: String(now), endTime: '0', searchStatus: 'INCOMPLETE', completedAreas: '', byTeam: by } });
        object.searches = { searche: all };
        setSearchIcon(props, 'INCOMPLETE');
    });
    return reread(properties);
}

/** Come out of a structure and end the search that is going as complete or partial */
export async function exitSearch(api: PluginAPI, id: string, status: 'COMPLETE' | 'PARTIAL'): Promise<WaspObject | undefined> {
    const properties = await edit(api, id, (object, now, _by, props) => {
        const latest = searches(object).at(-1);
        if (!latest || String(attrs(latest).searchStatus) !== 'INCOMPLETE') throw new EditError('No search is going');
        const a = attrs(latest);
        a.endTime = String(now);
        a.searchStatus = status;
        setSearchIcon(props, status);
    });
    return reread(properties);
}

/** The change that resolves an open request of an object, or of a victim in it. ATAK sets the resolver and the time, and nothing else */
export function resolveChange(requestUid: string): Change {
    return (object, now, by) => {
        const holders: { requests: Rec[]; victim?: Rec }[] = [
            { requests: list(isRec(object.requests) ? object.requests.request : undefined) },
            ...list(isRec(object.victims) ? object.victims.victim : undefined).map((victim) => ({
                victim,
                requests: list(isRec(victim.requests) ? victim.requests.request : undefined),
            })),
        ];
        for (const holder of holders) {
            const request = holder.requests.find((r) => attrs(r).uid === requestUid);
            if (!request) continue;
            const a = attrs(request);
            if (a.resolvedTime !== undefined && String(a.resolvedTime) !== '0') throw new EditError('This request is already resolved');
            a.resolvedTime = String(now);
            a.team = by;
            return holder.victim;
        }
        throw new EditError('This request is no longer on the marker');
    };
}
/** Resolve an open request of a marker on the map */
export async function resolveRequest(api: PluginAPI, id: string, requestUid: string): Promise<void> {
    await edit(api, id, resolveChange(requestUid));
}
/**
 * A victim's callsign starts with a code for its state (`CV.ORG.006` is a confirmed victim, `RV.ORG.006` the same one
 * rescued). ATAK renames the victim when the state changes and keeps the rest, which is the local ID prefix and the number
 */
const VICTIM_ICON: Record<string, string> = {
    POTENTIAL: 'victim_potential',
    CONFIRMED: 'victim_confirmed',
    RESCUED: 'victim_rescued',
    FATAL_POTENTIAL: 'victim_ftl_pot',
    FATAL_CONFIRMED: 'victim_ftl_confirmed',
    FATAL_REMOVED: 'victim_ftl_removed',
};

/** What ATAK's Victim Status dialog can do: rescue a victim, saying where to, or record a fatality */
export type VictimStatusChange =
    | { kind: 'rescue'; how: 'SHELTER' | 'EVAC' | 'MED_EVAC'; location?: string }
    | { kind: 'fatality' };

/**
 * Change the status of a victim, as ATAK's dialog does. `victimUid` is the victim inside a structure, vehicle, shelter or
 * other object, and is left out for a victim object, which is the victim itself. Only a victim inside an object can be
 * sheltering in place
 */
export async function updateVictimStatus(api: PluginAPI, id: string, victimUid: string | undefined, change: VictimStatusChange): Promise<WaspObject | undefined> {
    const properties = await edit(api, id, (object, _now, _by, props, kind) => {
        const inside = kind !== 'victim';
        let victim: Rec | undefined = inside ? undefined : object;
        if (inside) {
            victim = list(isRec(object.victims) ? object.victims.victim : undefined).find((v) => attrs(v).uid === victimUid);
        }
        if (!victim) throw new EditError('This victim is no longer on the marker');
        if (change.kind === 'rescue' && change.how === 'SHELTER' && !inside) throw new EditError('Only a victim inside something can shelter in place');

        const a = attrs(victim);
        const state = change.kind === 'rescue' ? 'RESCUED' : 'FATAL_CONFIRMED';
        a.victimState = state;
        a.victimRescueState = change.kind === 'rescue' ? change.how : 'EMPTY';
        a.newRescueLocation = change.kind === 'rescue' && change.how !== 'SHELTER' ? (change.location ?? '').trim() : '';

        const callsign = typeof a.callsign === 'string' ? a.callsign : '';
        if (callsign.includes('.')) a.callsign = callsign.replace(/^[^.]+/, VICTIM_PREFIX[state]);
        if (!inside) {
            // A victim object is its own marker, so its name and its icon change too
            if (typeof a.callsign === 'string') props.callsign = a.callsign;
            setIconName(props, VICTIM_ICON[state]);
        }
        return inside ? victim : undefined;
    });
    return reread(properties);
}

/** What ATAK's Structure Information dialog sets. The first part is for a structure only */
export interface StructureValues {
    damageLevel: 'NONE' | 'LIGHT' | 'HEAVY' | 'DESTROYED';
    type: 'NOT_SET' | 'RESIDENTIAL_SINGLE' | 'RESIDENTIAL_MULTI';
    constructionType: 'NOT_SET' | 'WOOD' | 'STEEL' | 'CONCRETE' | 'MASONRY';
    /** At least one, as in ATAK */
    floorsAbove: number;
    floorsBelow: number;
    /** `A` to `D`, or whatever the user typed for another reference point */
    entryWall: string;
    /** A floor above ground is 1 and up, below ground -1 and down */
    entryLevel: number;
}

/** What ATAK's dashboard of an `other` marker sets: its state in the workflow, and its subtype */
export interface OtherValues {
    /** The `yamlCotType` it is now, from the workflow of the kind it is */
    cotType: string;
    /** The id of one of the subtypes of that state, or null for none */
    subtype: string | null;
}
export interface ObjectValues {
    notes: string;
    /** For an object that can have hazards. Left out for the others */
    hazards?: string;
    structure?: StructureValues;
    other?: OtherValues;
    /** A hazard's type, which its icon follows */
    hazardType?: string;
    /** A shelter in place's state, which its icon follows */
    shelterState?: string;
    vehicle?: VehicleValues;
}
/** What ATAK's Vehicle Information dialog sets, apart from the notes and hazards */
export interface VehicleValues {
    vehicleType: string;
    make: string;
    model: string;
    year: string;
    license: string;
}

/** The wall and the callsign prefix a damage level gives, and the icon of a structure that has not been searched */
const DAMAGE_PREFIX: Record<string, string> = { NONE: 'NDS', LIGHT: 'LDS', HEAVY: 'HDS', DESTROYED: 'TDS' };
const DAMAGE_ICON: Record<string, string> = { NONE: 'no_damage', LIGHT: 'light_damage', HEAVY: 'heavy_damage', DESTROYED: 'destroyed' };
const TYPES = ['NOT_SET', 'RESIDENTIAL_SINGLE', 'RESIDENTIAL_MULTI'];
const CONSTRUCTIONS = ['NOT_SET', 'WOOD', 'STEEL', 'CONCRETE', 'MASONRY'];
export const MAX_FLOORS = 100;


/** Floors the way ATAK keeps them: one per number, named `Floor<n>`, above ground or below */
function setFloors(object: Rec, above: number, below: number): void {
    const floors = list(isRec(object.structureFloors) ? object.structureFloors.structureFloor : undefined);
    const keep: Rec[] = [];
    const side = (isAbove: boolean, count: number) => {
        const existing = floors.filter((f) => (attrs(f).aboveGround === true || attrs(f).aboveGround === 'true') === isAbove);
        // Taking floors away removes the highest numbers first, adding gives the next ones
        const byLevel = new Map(existing.map((f) => [Number(attrs(f).level), f]));
        for (let level = 1; level <= count; level++) {
            keep.push(byLevel.get(level) ?? { _attributes: { level: String(level), name: `Floor${level}`, aboveGround: isAbove } });
        }
    };
    side(true, above);
    side(false, below);
    object.structureFloors = { structureFloor: keep };
}

/** Set an attribute to one of the choices of a kind of object, and give the marker the icon of the choice */
function changeChoice(object: Rec, props: Rec, kind: string, expected: string, attribute: string, choices: Choice[], value: string): void {
    if (kind !== expected) throw new EditError(`Only a ${expected} has this`);
    const choice = choices.find((c) => c.value === value);
    if (!choice) throw new EditError('Unknown choice');
    attrs(object)[attribute] = choice.value;
    if (choice.icon) setIconPath(props, choice.icon);
}
const MAX_TEXT = 100;
/** A vehicle's type and the words that describe it: make, model, year and licence */
function changeVehicle(object: Rec, kind: string, values: VehicleValues): void {
    if (kind !== 'vehicle') throw new EditError('Only a vehicle has these');
    if (!VEHICLE_TYPES.some((t) => t.value === values.vehicleType)) throw new EditError('Unknown vehicle type');
    for (const text of [values.make, values.model, values.year, values.license]) {
        if (text.length > MAX_TEXT) throw new EditError(`Make, model, year and licence can be up to ${MAX_TEXT} characters`);
    }
    const a = attrs(object);
    a.vehicleType = values.vehicleType;
    a.make = values.make.trim();
    a.model = values.model.trim();
    a.year = values.year.trim();
    a.license = values.license.trim();
}
/**
 * Change an `other` marker's state or subtype, as ATAK's dashboard does with its two choices. A state is one of the kinds in
 * the workflow of the one it is. The callsign takes the code of the new kind and keeps its name and number, the CoT type and
 * the icon follow, and a subtype that the new state does not have is dropped
 */
function changeOther(object: Rec, props: Rec, kind: string, values: OtherValues): void {
    if (kind !== 'other') throw new EditError('Only an other marker has a state and a subtype');
    const a = attrs(object);
    const now = OTHER_KINDS[String(a.yamlCotType ?? '')];
    const next = OTHER_KINDS[values.cotType];
    if (!next || !now) throw new EditError('Unknown kind of marker');
    if (values.cotType !== a.yamlCotType && !now.workflow?.includes(values.cotType)) throw new EditError(`${now.name} cannot become ${next.name}`);
    const subtype = values.subtype ? next.subtypes?.find((x) => x.id === values.subtype) : undefined;
    if (values.subtype && !subtype) throw new EditError('Unknown subtype');
    if (values.cotType !== a.yamlCotType) {
        a.yamlCotType = values.cotType;
        const callsign = typeof a.callsign === 'string' ? a.callsign : '';
        if (next.prefix && callsign.includes('.')) {
            a.callsign = callsign.replace(/^[^.]+/, next.prefix);
            props.callsign = a.callsign;
        }
        props.type = `a-f-G-wasp-other-${values.cotType}`;
    }
    a.subtype = subtype ? subtype.id : 'null';
    setIconPath(props, subtype ? subtype.icon : next.icon);
}
/**
 * Change an object as ATAK's Structure Information dialog does: its notes and hazards, and for a structure its damage level,
 * building and construction type, floors and best entry. A structure's callsign starts with a code for its damage level
 * (`NDS.ORG.022` is a structure with no damage, `HDS.ORG.022` the same one with heavy damage), so the callsign changes with it
 */
export async function editObject(api: PluginAPI, id: string, values: ObjectValues): Promise<WaspObject | undefined> {
    const properties = await edit(api, id, (object, _now, _by, props, kind) => {
        const a = attrs(object);
        a.notes = toWire(values.notes);
        if (values.hazards !== undefined) {
            if (values.hazards.length > 500) throw new EditError('The hazards are too long');
            a.hazards = values.hazards.trim();
        }
        if (values.notes.length > 4000) throw new EditError('The notes are too long');

        if (values.other) changeOther(object, props, kind, values.other);
        if (values.hazardType !== undefined) changeChoice(object, props, kind, 'hazard', 'hazardType', HAZARD_TYPES, values.hazardType);
        if (values.shelterState !== undefined) changeChoice(object, props, kind, 'shelter', 'healthState', SHELTER_STATES, values.shelterState);
        if (values.vehicle) changeVehicle(object, kind, values.vehicle);
        const s = values.structure;
        if (!s) return;
        if (kind !== 'structure') throw new EditError('Only a structure has a damage level and floors');
        if (!DAMAGE_PREFIX[s.damageLevel] || !TYPES.includes(s.type) || !CONSTRUCTIONS.includes(s.constructionType)) throw new EditError('Unknown damage level or type');
        if (!Number.isInteger(s.floorsAbove) || !Number.isInteger(s.floorsBelow) || s.floorsAbove < 1 || s.floorsAbove > MAX_FLOORS || s.floorsBelow < 0 || s.floorsBelow > MAX_FLOORS) {
            throw new EditError(`There can be 1 to ${MAX_FLOORS} floors above ground and 0 to ${MAX_FLOORS} below`);
        }
        const wall = s.entryWall.trim();
        if (wall.length > 50) throw new EditError('The best entry is too long');
        const reachable = Number.isInteger(s.entryLevel) && s.entryLevel !== 0 && s.entryLevel <= s.floorsAbove && s.entryLevel >= -s.floorsBelow;
        if (!reachable) throw new EditError('The entry level is not one of the floors');

        const damageChanged = a.damageLevel !== s.damageLevel;
        a.damageLevel = s.damageLevel;
        a.type = s.type;
        a.constructionType = s.constructionType;
        setFloors(object, s.floorsAbove, s.floorsBelow);
        // ATAK keeps the wall it had when none is chosen
        const before = isRec(object.structureEntry) ? attrs(object.structureEntry).wall : undefined;
        object.structureEntry = { _attributes: { level: String(s.entryLevel), wall: wall || (typeof before === 'string' ? before : '') } };

        if (damageChanged && typeof a.callsign === 'string' && a.callsign.includes('.')) {
            a.callsign = a.callsign.replace(/^[^.]+/, DAMAGE_PREFIX[s.damageLevel]);
            props.callsign = a.callsign;
        }
        // The icon follows the latest search once there is one. Before that it is the damage level, in the multi residence
        // form for a multi residence, which is what ATAK draws unless the user switched that off
        const latest = searches(object).at(-1);
        const searched = latest && String(attrs(latest).searchStatus) !== 'NOT_SET';
        if (!searched) setIconName(props, `${s.type === 'RESIDENTIAL_MULTI' ? 'multi_residence' : 'structure'}_${DAMAGE_ICON[s.damageLevel]}`);
    });
    return reread(properties);
}


/**
 * Ask for something, as ATAK's Create Request dialog does: the needs (people, equipment or supplies) and notes. The request
 * starts open, made now, with nobody having resolved it. It goes on the object, or on one of its victims when `victimUid`
 * is given
 */
export async function addRequest(api: PluginAPI, id: string, request: { need: string; notes: string }, victimUid?: string): Promise<WaspObject | undefined> {
    const need = request.need.trim();
    const notes = request.notes.trim();
    if (!need && !notes) throw new EditError('Say what is needed');
    if (need.length > 500 || notes.length > 4000) throw new EditError('The request is too long');

    const properties = await edit(api, id, (object, now) => {
        let holder = object;
        let victim: Rec | undefined;
        if (victimUid) {
            victim = list(isRec(object.victims) ? object.victims.victim : undefined).find((v) => attrs(v).uid === victimUid);
            if (!victim) throw new EditError('This victim is no longer on the marker');
            holder = victim;
        }
        const requests = list(isRec(holder.requests) ? holder.requests.request : undefined);
        requests.push({ _attributes: { uid: newUid(), requestTime: String(now), resolvedTime: '0', requestNeed: need, notes: toWire(notes), team: '' } });
        holder.requests = { request: requests };
        return victim;
    });
    return reread(properties);
}

/**
 * The number of potential victims someone has entered for an object, which ATAK stores as a number and does not tally from
 * victims. It is what the plus and minus beside "Potential" change
 */
export async function setPotentialVictims(api: PluginAPI, id: string, count: number): Promise<WaspObject | undefined> {
    if (!Number.isInteger(count) || count < 0 || count > 9999) throw new EditError('The number of potential victims must be from 0 to 9999');
    const properties = await edit(api, id, (object) => {
        const a = attrs(object);
        if (a.potentialVictimCount === undefined) throw new EditError('This kind of object has no potential victims');
        a.potentialVictimCount = String(count);
    });
    return reread(properties);
}

/**
 * Put files on a marker, which holds them as a list of hashes in `attachments`. The files are kept in the order they were
 * added, and one that is already listed is not listed twice
 */
export async function addAttachments(api: PluginAPI, id: string, hashes: string[]): Promise<void> {
    if (!hashes.length) return;
    await edit(api, id, (_object, _now, _by, props) => {
        const have = Array.isArray(props.attachments) ? props.attachments.filter((h): h is string => typeof h === 'string') : [];
        props.attachments = [...have, ...hashes.filter((h) => !have.includes(h))];
    });
}

/**
 * Add victims to a structure, vehicle, shelter or other object, as ATAK's Add Victim, Confirm and Bulk Add do. Each victim is
 * a record inside the object, placed where the object is, numbered after the user's other victims and credited to them.
 * `potentialChange` is what the object's potential count changes by: Confirm takes one off, and Bulk Add's potential count
 * adds to it
 */
export async function addVictims(api: PluginAPI, id: string, victims: VictimValues[], potentialChange = 0): Promise<WaspObject | undefined> {
    if (victims.length + Math.max(0, potentialChange) > MAX_BULK) throw new EditError(`Please limit bulk add to ${MAX_BULK} total`);
    if (!victims.length && !potentialChange) throw new EditError('There is nothing to add');
    victims.forEach(checkVictim);
    const [creator, existing] = await Promise.all([creatorOf(api), everyWaspObject(api)]);
    const name = callsignName(creator.callsign);
    const ids = nextVictimIds(name, existing, victims.length);
    const properties = await edit(api, id, (object, now, by) => {
        const a = attrs(object);
        // Only an object that counts potential victims holds victims
        if (a.potentialVictimCount === undefined) throw new EditError('This kind of object cannot hold victims');
        if (potentialChange) {
            const count = Number(a.potentialVictimCount) || 0;
            if (count + potentialChange < 0) throw new EditError('There are no potential victims to confirm');
            a.potentialVictimCount = String(count + potentialChange);
        }
        const have = list(isRec(object.victims) ? object.victims.victim : undefined);
        victims.forEach((v, i) => {
            have.push(victimElement(v, { name, id: ids[i], uid: newUid(), creatorUid: creator.uid, by, now, lat: a.lat, lon: a.lon }));
        });
        object.victims = { victim: have };
    });
    return reread(properties);
}
/**
 * Change what is known of a victim, as ATAK's Victim Information dialog does when it is opened again: the state, movement,
 * age, sex, triage and notes. `victimUid` is the victim inside an object, and is left out for a victim object, which is the
 * victim itself. A change of state renames the victim, as ATAK does
 */
export async function editVictim(api: PluginAPI, id: string, victimUid: string | undefined, values: VictimValues): Promise<WaspObject | undefined> {
    checkVictim(values);
    const properties = await edit(api, id, (object, _now, _by, props, kind) => {
        const inside = kind !== 'victim';
        const victim = inside ? list(isRec(object.victims) ? object.victims.victim : undefined).find((v) => attrs(v).uid === victimUid) : object;
        if (!victim) throw new EditError('This victim is no longer on the marker');
        const a = attrs(victim);
        const stateChanged = a.victimState !== values.state;
        a.victimState = values.state;
        a.movementStatus = values.movement;
        a.age = values.age;
        a.sex = values.sex;
        a.triageState = values.triage;
        a.notes = toWire(values.notes);
        const callsign = typeof a.callsign === 'string' ? a.callsign : '';
        if (stateChanged && callsign.includes('.')) a.callsign = callsign.replace(/^[^.]+/, VICTIM_PREFIX[values.state]);
        if (!inside) {
            if (typeof a.callsign === 'string') props.callsign = a.callsign;
            if (stateChanged) setIconName(props, VICTIM_ICON[values.state]);
        }
        return inside ? victim : undefined;
    });
    return reread(properties);
}

/**
 * Take a victim out of the object that holds it, as ATAK's delete button on a victim does, which is the object's own record
 * of its victims. The last victim takes the `victims` element with it, as ATAK writes an object that has none.
 *
 * ATAK merges the victims of an object it receives one by one and never removes one that is missing from the update, so a
 * device that already has the victim keeps it until someone removes it there. An update with no `victims` element at all
 * does clear them all
 */
export async function removeVictim(api: PluginAPI, id: string, victimUid: string): Promise<WaspObject | undefined> {
    const properties = await edit(api, id, (object) => {
        const have = list(isRec(object.victims) ? object.victims.victim : undefined);
        const keep = have.filter((v) => attrs(v).uid !== victimUid);
        if (keep.length === have.length) throw new EditError('This victim is no longer on the marker');
        if (keep.length) object.victims = { victim: keep };
        else delete object.victims;
    });
    return reread(properties);
}

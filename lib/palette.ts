import { OTHER_ICONS } from './other-icons.ts';
import { WASP_ICONSET } from './constants.ts';
import { HAZARD_TYPES } from './kinds.ts';

/** What a marker of the palette is, and the values a new object of it starts with */
export interface PaletteItem {
    name: string;
    kind: 'structure' | 'shelter' | 'victim' | 'vehicle' | 'hazard' | 'extra' | 'helicopter' | 'flood' | 'targeted_search' | 'other';
    /** Structure: how damaged it is */
    damageLevel?: 'NONE' | 'LIGHT' | 'HEAVY' | 'DESTROYED';
    /** Structure: `RESIDENTIAL_MULTI` for a multi residence. Vehicle, hazard and extra: their type */
    type?: string;
    /** Shelter in place: its health. Victim: its state */
    state?: string;
    /** Other: the kind of marker it is, which is what the `yamlCotType` of the object says */
    cotType?: string;
    /** Other: the code a callsign starts with */
    prefix?: string;
}

/** A group of markers in a set, such as Structures or Victims */
export interface PaletteGroup {
    title: string;
    items: PaletteItem[];
}

/** One of the icon sets of ATAK's WASP, such as Wide Area Search */
export interface PaletteSet {
    title: string;
    groups: PaletteGroup[];
}

/**
 * Identifies the kind of object a palette entry makes. The same kind is in several sets, so a favourite is the kind and not
 * the entry: a structure with no damage is one favourite whichever set it was chosen from
 */
export function itemKey(item: PaletteItem): string {
    return [item.kind, item.damageLevel, item.type, item.state, item.cotType].filter(Boolean).join(':');
}

/** The path in the WASP iconset of the picture of a marker, which is also the icon of the marker on the map */
export function itemIconPath(item: PaletteItem): string | undefined {
    switch (item.kind) {
        case 'structure': {
            const family = item.type === 'RESIDENTIAL_MULTI' ? 'multi_residence' : 'structure';
            const level = { NONE: 'no_damage', LIGHT: 'light_damage', HEAVY: 'heavy_damage', DESTROYED: 'destroyed' }[item.damageLevel ?? 'NONE'];
            return `WASP Icons/${family}_${level}`;
        }
        case 'shelter': return `WASP Icons/shelter_in_place_${(item.state ?? 'UNKNOWN').toLowerCase()}`;
        case 'victim': return `WASP Icons/${({ POTENTIAL: 'victim_potential', CONFIRMED: 'victim_confirmed', FATAL_POTENTIAL: 'victim_ftl_pot', FATAL_CONFIRMED: 'victim_ftl_confirmed' } as Record<string, string>)[item.state ?? 'POTENTIAL']}`;
        case 'vehicle': return 'WASP Icons/vehicle';
        case 'hazard': return HAZARD_TYPES.find((t) => t.value === item.type)?.icon ?? 'WASP Icons/hazard_generic';
        case 'extra': return `WASP Icons/extra_${(item.type ?? 'TYPE_21').replace('TYPE_', '')}`;
        case 'helicopter': return 'WASP Icons/helicopter';
        case 'flood': return 'WASP Icons/flood_water_level';
        case 'targeted_search': return 'WASP Icons/targeted_search';
        case 'other': return item.cotType ? OTHER_ICONS[item.cotType] : undefined;
    }
}

/** The name of the icon as the app knows it: `<iconset uid>:<path>` */
export function itemIconName(item: PaletteItem): string | undefined {
    const path = itemIconPath(item);
    return path ? `${WASP_ICONSET}:${path}` : undefined;
}

/** Every entry of the sets, to look one up by its kind */
export function findItem(sets: readonly PaletteSet[], key: string): PaletteItem | undefined {
    for (const set of sets) {
        for (const group of set.groups) {
            const hit = group.items.find((item) => itemKey(item) === key);
            if (hit) return hit;
        }
    }
    return undefined;
}

/** The model of a WASP object as the plugin reads it from `properties.extensions.wasp` */

export const KINDS = [
    'structure', 'victim', 'hazard', 'vehicle', 'shelter', 'helicopter', 'flood', 'extra', 'targeted_search', 'other',
] as const;

export type WaspKind = typeof KINDS[number];

export interface WaspCounts {
    confirmedVictims: number;
    potentialVictims: number;
    confirmedCasualties: number;
    potentialCasualties: number;
}

export interface WaspRequest {
    /** Identifies the request when it is changed */
    uid?: string;
    need?: string;
    /** The callsign of whoever resolved it. ATAK sets it only when a request is resolved */
    resolvedBy?: string;
    notes?: string;
    requested?: Date;
    resolved?: Date;
}

export interface WaspSearch {
    status?: string;
    team?: string;
    started?: Date;
    ended?: Date;
    completedAreas?: string;
}

export interface WaspFloor {
    level?: number;
    name: string;
    aboveGround: boolean;
}

export interface WaspVictim {
    /** Identifies the victim when it is changed */
    uid?: string;
    state?: string;
    triage?: string;
    movement?: string;
    rescue?: string;
    age?: string;
    sex?: string;
    first?: string;
    last?: string;
    barcode?: string;
    /** Where the victim was taken */
    rescueLocation?: string;
    /** The device that created it. Only a uid is written, not a callsign */
    creatorUid?: string;
    callsign?: string;
    notes?: string;
    updated?: Date;
    requests: WaspRequest[];
}

export interface WaspObject {
    kind: WaspKind;
    uid?: string;
    callsign?: string;
    notes?: string;
    hazards?: string;
    updated?: Date;
    updatedBy?: string;
    /** Callsign of the person who created it, from the marker's own link */
    creatorCallsign?: string;
    /** The device that created it, as written in the object */
    creatorUid?: string;
    createdOffline?: boolean;
    /** Structure, shelter, vehicle and other carry these four counts */
    counts?: WaspCounts;
    /** Kind specific enum and text values, keyed by their WASP attribute name */
    fields: Record<string, string>;
    requests: WaspRequest[];
    searches: WaspSearch[];
    floors: WaspFloor[];
    entry?: { level?: number; wall?: string };
    victims: WaspVictim[];
    /** For a `victim` object: the person it records. The personal fields are here and never in `fields` */
    subject?: WaspVictim;
    /** Anything unexpected that was tolerated while reading */
    warnings: string[];
}

export interface WaspUnsupported {
    unsupportedVersion: string;
}

export type WaspResult = WaspObject | WaspUnsupported;

export function isUnsupported(r: WaspResult): r is WaspUnsupported {
    return 'unsupportedVersion' in r;
}

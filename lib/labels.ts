import { hostTime } from './hostTime.ts';
import type { WaspKind, WaspObject } from './schema.ts';

export const KIND_LABELS: Record<WaspKind, string> = {
    structure: 'Structure',
    victim: 'Victim',
    hazard: 'Hazard',
    vehicle: 'Vehicle',
    shelter: 'Shelter in place',
    helicopter: 'Helicopter',
    flood: 'Flood',
    extra: 'Extra marker',
    targeted_search: 'Targeted search',
    other: 'Other',
};

/** Colour and text for a structure's damage level */
export const DAMAGE: Record<string, { label: string; title: string; colour: string }> = {
    NONE: { label: 'No damage', title: 'No Damage Structure', colour: '#2fb344' },
    LIGHT: { label: 'Light damage', title: 'Light Damage Structure', colour: '#f59f00' },
    HEAVY: { label: 'Heavy damage', title: 'Heavy Damage Structure', colour: '#f76707' },
    DESTROYED: { label: 'Destroyed', title: 'Destroyed Structure', colour: '#d63939' },
};

export const DAMAGE_ORDER = ['NONE', 'LIGHT', 'HEAVY', 'DESTROYED'];

/** `RESIDENTIAL_MULTI` becomes `Residential multi`. An unknown value is still readable */
export function humanise(value: string | undefined): string {
    if (!value) return '';
    const text = value.replace(/_/g, ' ').toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
}

export function damageOf(value: string | undefined): { label: string; title: string; colour: string } {
    return (value && DAMAGE[value]) || { label: humanise(value) || 'Unknown', title: humanise(value) || 'Unknown', colour: '#667382' };
}

/** `confirmed-weapon` becomes `Confirmed weapon` */
export function otherLabel(yamlCotType: string | undefined): string {
    return humanise(yamlCotType?.replace(/-/g, '_')) || KIND_LABELS.other;
}

/** The readable type of an object: `Multi residence`, `Hazard`, `Confirmed weapon` */
export function typeLabel(wasp: WaspObject): string {
    if (wasp.kind === 'other') return otherLabel(wasp.fields.yamlCotType);
    if (wasp.kind === 'structure' && wasp.fields.type === 'RESIDENTIAL_MULTI') return 'Multi residence';
    return KIND_LABELS[wasp.kind];
}

/** ATAK's words for a victim's state and for where a rescued victim went */
export const VICTIM_STATES: Record<string, string> = {
    POTENTIAL: 'Potential',
    CONFIRMED: 'Confirmed',
    RESCUED: 'Rescued',
    FATAL_POTENTIAL: 'Potential Fatality',
    FATAL_CONFIRMED: 'Confirmed Fatality',
    FATAL_REMOVED: 'Fatality Removed',
};
export const RESCUE_STATES: Record<string, string> = { SHELTER: 'Shelter in place', EVAC: 'Evacuated', MED_EVAC: 'Med-evacuated' };

export function victimState(value: string | undefined): string {
    return (value && VICTIM_STATES[value]) || humanise(value);
}

export function rescueState(value: string | undefined): string {
    return (value && RESCUE_STATES[value]) || humanise(value);
}

/** A short "2 min ago" style text, falling back to the date for old values */
export function ago(date: Date | undefined, now = Date.now()): string {
    if (!date) return '';
    const s = Math.max(0, Math.round((now - date.getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
    return date.toISOString().slice(0, 10);
}

/**
 * How long ago, in ATAK's words: `37m ago`, `11h 37m ago` and from a day on `1d 5h`
 */
export function atakAgo(date: Date | undefined, now = Date.now()): string {
    if (!date) return '';
    const ms = now - date.getTime();
    if (ms <= 0) return '0m ago';
    const minutes = Math.floor(ms / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
    return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** ATAK's `HH:mm MMM dd`, in the time zone and on the clock of the settings of the app when it has them */
export function atakTime(date: Date | undefined): string {
    if (!date) return '';
    const appTime = hostTime(date, 'time');
    const appDay = hostTime(date, 'day');
    if (appTime !== undefined && appDay !== undefined) {
        // The app writes the day as `13 Dec` (`13 Dec 2025` in another year), ATAK as `Dec 13`
        const parts = /^(\d{1,2}) (\w{3})( \d{4})?$/.exec(appDay);
        return `${appTime} ${parts ? `${parts[2]} ${parts[1]}${parts[3] ?? ''}` : appDay}`;
    }
    const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
    const day = date.toLocaleDateString('en-GB', { month: 'short', day: '2-digit' }).split(' ').reverse().join(' ');
    return `${time} ${day}`;
}

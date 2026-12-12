import { EditError, toWire } from './wire.ts';
/**
 * The victim records of a WASP object, as ATAK's Victim Information dialog makes them. Used when a victim is added to an
 * object that is there, and when an object is made with victims in it
 */
/** The code a victim's callsign starts with, by its state */
export const VICTIM_PREFIX: Record<string, string> = { POTENTIAL: 'PV', CONFIRMED: 'CV', RESCUED: 'RV', FATAL_POTENTIAL: 'PF', FATAL_CONFIRMED: 'CF', FATAL_REMOVED: 'RF' };
/** What ATAK's Victim Information dialog sets */
export interface VictimValues {
    state: 'POTENTIAL' | 'CONFIRMED' | 'RESCUED' | 'FATAL_POTENTIAL' | 'FATAL_CONFIRMED' | 'FATAL_REMOVED';
    movement: 'UNKNOWN' | 'AMBULATORY' | 'NON_AMBULATORY';
    age: 'UNKNOWN' | 'ADULT' | 'CHILD';
    sex: 'UNKNOWN' | 'MALE' | 'FEMALE';
    triage: 'UNKNOWN' | 'IMMEDIATE' | 'DELAYED' | 'MINIMAL' | 'EXPECTANT';
    notes: string;
}
/** The most victims ATAK's Bulk Add makes at once */
export const MAX_BULK = 100;
/** A victim no one has described: the values ATAK gives it */
export const BLANK_VICTIM: VictimValues = { state: 'CONFIRMED', movement: 'UNKNOWN', age: 'UNKNOWN', sex: 'UNKNOWN', triage: 'UNKNOWN', notes: '' };
const MOVEMENTS = ['UNKNOWN', 'AMBULATORY', 'NON_AMBULATORY'];
const AGES = ['UNKNOWN', 'ADULT', 'CHILD'];
const SEXES = ['UNKNOWN', 'MALE', 'FEMALE'];
const TRIAGES = ['UNKNOWN', 'IMMEDIATE', 'DELAYED', 'MINIMAL', 'EXPECTANT'];
export function checkVictim(v: VictimValues): void {
    if (!(v.state in VICTIM_PREFIX) || !MOVEMENTS.includes(v.movement) || !AGES.includes(v.age) || !SEXES.includes(v.sex) || !TRIAGES.includes(v.triage)) {
        throw new EditError('Unknown victim value');
    }
    if (v.notes.length > 4000) throw new EditError('The notes are too long');
}
/** Where a victim record goes and who makes it */
export interface VictimContext {
    /** The name in the callsign, and the number */
    name: string;
    id: string;
    uid: string;
    creatorUid: string;
    /** The callsign of whoever makes it */
    by: string;
    now: number;
    /** A victim in an object is where the object is */
    lat: unknown;
    lon: unknown;
}
export function victimElement(v: VictimValues, o: VictimContext): Record<string, unknown> {
    return {
        _attributes: {
            victimState: v.state,
            triageState: v.triage,
            movementStatus: v.movement,
            victimRescueState: 'EMPTY',
            newRescueLocation: '',
            sex: v.sex,
            age: v.age,
            first: '',
            last: '',
            barcodeId: '',
            notes: toWire(v.notes),
            uid: o.uid,
            creatorUid: o.creatorUid,
            callsign: `${VICTIM_PREFIX[v.state]}.${o.name}.${o.id}`,
            callsignId: o.id,
            createdOffline: true,
            lastUpdateCallsign: o.by,
            lastUpdateMillis: String(o.now),
            lat: String(o.lat ?? ''),
            lon: String(o.lon ?? ''),
        },
    };
}

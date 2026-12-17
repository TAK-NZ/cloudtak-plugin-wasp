import type { HostMission } from './host.ts';
import type { EventChoice } from './source.ts';
/**
 * Where a new WASP marker is filed. A WASP marker is always filed in a Data Sync, never broadcast:
 *
 * - With no Event it goes to the active Data Sync. Without one the user chooses one they can add to, or makes one.
 * - For an Event it goes to a Data Sync of that Event: the active one if it is one of them, else the one the user chooses.
 *   Nothing is guessed, and a marker is never filed in a Data Sync that is not the Event's
 */
export type Filing =
    /** The marker goes to `mission`. `active` is whether that is the active Data Sync */
    | { state: 'ready'; mission: string; active: boolean }
    /** The user chooses one of `options`. `reason` is why the app did not */
    | { state: 'choose'; options: HostMission[]; reason: 'none-active' | 'event-none-active' | 'active-not-in-event' }
    /** The Event has no Data Sync, so one has to be made or added on its page */
    | { state: 'event-no-sync' }
    /** The Event has Data Syncs, but the user is not subscribed to any of them or may not add to them */
    | { state: 'event-no-access' }
    /** No Event, and there is no Data Sync the user can add to */
    | { state: 'no-sync' };
export interface FilingInput {
    /** The Event the marker is for, if any */
    event?: EventChoice;
    /** The Data Syncs the user is subscribed to and can add to */
    writable: readonly HostMission[];
    /** The active Data Sync of the user */
    active?: string;
    /** The Data Sync the user chose here when none was active */
    picked?: string;
}
export function resolveFiling({ event, writable, active, picked }: FilingInput): Filing {
    const options = event ? writable.filter((m) => event.missions.some((e) => e.guid === m.guid)) : [...writable];
    if (event && !event.missions.length) return { state: 'event-no-sync' };
    if (event && !options.length) return { state: 'event-no-access' };
    if (!event && !options.length) return { state: 'no-sync' };
    if (active && options.some((m) => m.guid === active)) return { state: 'ready', mission: active, active: true };
    if (picked && options.some((m) => m.guid === picked)) return { state: 'ready', mission: picked, active: false };
    if (!event) return { state: 'choose', options, reason: 'none-active' };
    return { state: 'choose', options, reason: active ? 'active-not-in-event' : 'event-none-active' };
}

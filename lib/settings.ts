import { ref } from 'vue';
import type { Ref } from 'vue';

/**
 * Settings of the plugin that belong to this device: the browser or the app it runs in. CloudTAK has no per-user setting for
 * plugins yet, so they do not follow the user to another device
 */
const PREFIX = 'cloudtak-plugin-wasp:';

function read<T>(key: string, fallback: T): T {
    try {
        const raw = globalThis.localStorage?.getItem(PREFIX + key);
        return raw === null || raw === undefined ? fallback : (JSON.parse(raw) as T);
    } catch {
        return fallback;
    }
}

/** A value that is kept on this device, and that every part of the plugin sees change at once */
const cache = new Map<string, Ref<unknown>>();

export function useSetting<T>(key: string, fallback: T): Ref<T> {
    const existing = cache.get(key);
    if (existing) return existing as Ref<T>;
    const value = ref(read(key, fallback)) as Ref<T>;
    cache.set(key, value as Ref<unknown>);
    return value;
}

export function saveSetting<T>(key: string, value: T): void {
    const cached = cache.get(key);
    if (cached) cached.value = value;
    try {
        globalThis.localStorage?.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
        // Storage can be full or switched off. The setting then lasts until the page is closed
    }
}

/** How floors are named. NZ counts from the ground floor, the US from the 1st floor, ATAK from Floor 1 */
export type FloorNaming = 'nz' | 'us' | 'atak';
export const FLOOR_NAMING_KEY = 'floor-naming';
export const useFloorNaming = (): Ref<FloorNaming> => useSetting<FloorNaming>(FLOOR_NAMING_KEY, 'nz');
/**
 * The name that goes into the callsigns of the markers this user makes (`NDS.<name>.005`). Empty means the user's own callsign
 * is used, which is the default. It is ATAK's "Offline Marker Prefix", for a user who wants something shorter or different
 */
export const CALLSIGN_NAME_KEY = 'callsign-name';
export const useCallsignName = (): Ref<string> => useSetting<string>(CALLSIGN_NAME_KEY, '');
/** Whether the counts of victims and requests are drawn under the callsign of a marker on the map, as ATAK draws them */
export const MAP_LABELS_KEY = 'map-labels';
export const useMapLabels = (): Ref<boolean> => useSetting<boolean>(MAP_LABELS_KEY, true);

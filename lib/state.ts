import { onBeforeUnmount, ref } from 'vue';
import type { Ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { features } from './host.ts';
import type { DBFeature } from './host.ts';
import { parseWasp } from './parse.ts';
import { isUnsupported } from './schema.ts';
import type { WaspObject } from './schema.ts';

/** What the host knows of sending a marker to its Data Sync */
export interface SyncState {
    synced?: boolean;
    attempts?: number;
    error?: string;
}

export interface WaspRow {
    id: string;
    callsign: string;
    wasp: WaspObject;
    coordinates?: [number, number];
    /** The marker's picture, as the app names an icon: `<iconset uid>:<path>` */
    icon?: string;
    /** The hashes of the files the marker carries */
    attachments?: string[];
    /** The Data Sync the marker is filed in, when it is in one */
    mission?: string;
    /** Whether the Data Sync has the marker. Only the TAK-NZ fork of CloudTAK reports it */
    sync?: SyncState;
    /** For a report read over the API: the feature as the server sent it, which a change is made on and sent back */
    source?: { path: string; properties: Record<string, unknown>; geometry: unknown };
}

export interface Unsupported {
    id: string;
    callsign: string;
    version: string;
}


/** The properties of a marker carry a WASP report */
export function hasWaspProps(props: Record<string, unknown> | undefined): boolean {
    const ext = props?.extensions as Record<string, unknown> | undefined;
    return !!ext && ext.wasp !== undefined;
}

export function hasWasp(feature: DBFeature): boolean {
    return hasWaspProps(feature.properties as unknown as Record<string, unknown> | undefined);
}

function coordinatesOf(feature: DBFeature): [number, number] | undefined {
    const geom = feature.geometry as { type?: string; coordinates?: unknown } | undefined;
    if (geom?.type !== 'Point' || !Array.isArray(geom.coordinates)) return undefined;
    const [lng, lat] = geom.coordinates as number[];
    return typeof lng === 'number' && typeof lat === 'number' ? [lng, lat] : undefined;
}

/**
 * The icon of a marker as the app names it, `<iconset uid>:<path>`. A marker has it that way when CloudTAK made it, and as
 * `<iconset uid>/<path>.png` when the TAK Server sent it
 */
export function iconNameOf(properties: Record<string, unknown> | undefined): string | undefined {
    const icon = properties?.icon;
    if (typeof icon !== 'string' || !icon) return undefined;
    if (icon.includes(':')) return icon.replace(/\.png$/i, '');
    const slash = icon.indexOf('/');
    return slash > 0 ? `${icon.slice(0, slash)}:${icon.slice(slash + 1).replace(/\.png$/i, '')}` : undefined;
}
/** The hashes of the files a marker carries */
export function attachmentsOfProps(properties: Record<string, unknown> | undefined): string[] {
    const list = properties?.attachments;
    return Array.isArray(list) ? list.filter((h): h is string => typeof h === 'string' && h.length > 0) : [];
}
export type Section = 'info' | 'search' | 'requests' | 'victims';
/**
 * The part of a report that something outside it, like the radial menu, asks to be shown. The report takes it when it is
 * open or when it opens, and clears it
 */
export const requestedSection: Ref<{ id: string; section: Section } | undefined> = ref();
/** The host's record of sending the marker to a Data Sync. A marker that is not filed in one has none */
function syncOf(feature: DBFeature): SyncState | undefined {
    const f = feature as { mission?: string; synced?: boolean; attempts?: number; error?: string };
    if (!f.mission || f.synced === undefined) return undefined;
    return { synced: f.synced, attempts: f.attempts, error: f.error };
}

export function toRow(feature: DBFeature): WaspRow | Unsupported | undefined {
    const result = parseWasp(feature.properties);
    if (!result) return undefined;
    const callsign = String((feature.properties as { callsign?: string }).callsign ?? feature.id);

    if (isUnsupported(result)) return { id: String(feature.id), callsign, version: result.unsupportedVersion };
    return { id: String(feature.id), callsign: result.callsign ?? callsign, wasp: result, coordinates: coordinatesOf(feature), icon: iconNameOf(feature.properties as unknown as Record<string, unknown>), attachments: attachmentsOfProps(feature.properties as unknown as Record<string, unknown>), mission: (feature as { mission?: string }).mission, sync: syncOf(feature) };
}

/** Every WASP object on the map, newest first. Subscribes once and ends with the component */
export function useWaspRows(api: PluginAPI) {
    const rows = ref<WaspRow[]>([]);
    const unsupported = ref<Unsupported[]>([]);
    const loading = ref(true);
    const error = ref<Error | undefined>();

    // Markers filed in a Data Sync are stored apart from the ones received live, so ask for both
    const sub = features(api).stream({ filter: hasWasp, missions: true }).subscribe({
        next: (list) => {
            const good: WaspRow[] = [];
            const skipped: Unsupported[] = [];
            for (const feature of list) {
                const row = toRow(feature);
                if (!row) continue;
                if ('wasp' in row) good.push(row);
                else skipped.push(row);
            }
            good.sort((a, b) => (b.wasp.updated?.getTime() ?? 0) - (a.wasp.updated?.getTime() ?? 0));
            rows.value = good;
            unsupported.value = skipped;
            loading.value = false;
        },
        error: (err: unknown) => {
            error.value = err instanceof Error ? err : new Error(String(err));
            loading.value = false;
        },
    });

    onBeforeUnmount(() => sub.unsubscribe());
    return { rows, unsupported, loading, error };
}

/** One object by feature id. Ends with the component */
export function useWaspRow(api: PluginAPI, id: string) {
    const row = ref<WaspRow | Unsupported | undefined>();
    const loading = ref(true);

    const sub = features(api).streamOne(id, { missions: true }).subscribe({
        next: (feature) => {
            row.value = feature ? toRow(feature) : undefined;
            loading.value = false;
        },
        error: () => { loading.value = false; },
    });

    onBeforeUnmount(() => sub.unsubscribe());
    return { row, loading };
}

/** The signed-in user's callsign, to tell which markers are theirs */
export async function myCallsign(api: PluginAPI): Promise<string | undefined> {
    try {
        return (await api.profile.get('tak_callsign')) || undefined;
    } catch {
        return undefined;
    }
}

/** Every WASP object on the map, from the markers received live and from the Data Syncs, which a new ID is numbered after */
export async function everyWaspObject(api: PluginAPI): Promise<WaspObject[]> {
    const all = await features(api).list({ filter: hasWasp, missions: true });
    const out: WaspObject[] = [];
    for (const feature of all) {
        const row = toRow(feature);
        if (row && 'wasp' in row) out.push({ ...row.wasp, callsign: row.wasp.callsign ?? row.callsign });
    }
    return out;
}

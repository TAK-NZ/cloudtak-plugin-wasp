import type { Component } from 'vue';
import type { PluginAPI, DBFeature } from '@tak-ps/cloudtak';

interface Stream<T> {
    subscribe(observer: { next: (value: T) => void; error?: (err: unknown) => void }): { unsubscribe(): void };
}

/**
 * The feature reads with the `missions` option, which also returns the features of the Data Syncs the user is
 * subscribed to. The TAK-NZ fork of CloudTAK has it and the published types do not. A host without it ignores the
 * option and returns only the features received live.
 */
interface FeatureReads {
    list(opts?: { filter?: (feature: DBFeature) => boolean; missions?: boolean }): Promise<DBFeature[]>;
    stream(opts: { filter?: (feature: DBFeature) => boolean; missions?: boolean }): Stream<DBFeature[]>;
    streamOne(uid: string, opts?: { missions?: boolean }): Stream<DBFeature | undefined>;
}

export function features(api: PluginAPI): FeatureReads {
    return api.feature as unknown as FeatureReads;
}

export type { DBFeature };

/** The tab on a marker's page. Only the TAK-NZ fork of CloudTAK has it */
export interface CoTTabHost {
    add(tab: {
        key: string;
        label: string;
        icon?: Component;
        component: Component;
        match?: (feature: { id: string; properties: Record<string, unknown> }) => boolean;
        position?: 'first' | 'last';
        default?: boolean;
    }): void;
    remove(key: string): void;
}

/** An item on the radial menu of a marker. Only the TAK-NZ fork of CloudTAK has it */
export interface RadialHost {
    add(item: {
        key: string;
        label: string;
        icon: string;
        match?: (feature: { id: string; properties: Record<string, unknown> }) => boolean;
        onClick: (feature: { id: string; properties: Record<string, unknown> }) => void | Promise<void>;
    }): void;
    remove(key: string): void;
    /** An item on the menu of a place on the map */
    addPlace?(item: { key: string; label: string; icon: string; onClick: (place: { lngLat: [number, number] }) => void | Promise<void> }): void;
    removePlace?(key: string): void;
}

export function radialOf(api: PluginAPI): RadialHost | undefined {
    return (api as unknown as { radial?: RadialHost }).radial;
}

export function tabsOf(api: PluginAPI): CoTTabHost | undefined {
    return (api as unknown as { cotTabs?: CoTTabHost }).cotTabs;
}

/** A feature as `feature.add` takes it */
export interface FeatureInput {
    id: string;
    type: 'Feature';
    path: string;
    properties: Record<string, unknown>;
    geometry: unknown;
}

/**
 * Writing features, which the TAK-NZ fork of CloudTAK has. A feature that is already on the map (received live or filed in
 * a Data Sync) is updated in place, and the change is sent to the TAK Server
 */
interface FeatureWrites {
    add(features: FeatureInput[], opts?: { mission?: string }): Promise<void>;
}

export function canWrite(api: PluginAPI): boolean {
    return typeof (api.feature as unknown as Partial<FeatureWrites>).add === 'function';
}

export async function writeFeature(api: PluginAPI, feature: FeatureInput): Promise<void> {
    await (api.feature as unknown as FeatureWrites).add([feature]);
}

/**
 * Take a feature off the map and out of its Data Sync, as the radial menu's trash does. The `mission` option is the TAK-NZ
 * fork's: a host without it finds only features received live
 */
export async function removeFeature(api: PluginAPI, id: string): Promise<void> {
    await (api.feature as unknown as { remove(ids: string[], opts?: { mission?: boolean }): Promise<void> }).remove([id], { mission: true });
}
/** One feature as it is now, from either store, or undefined when it is not on the map */
export function currentFeature(api: PluginAPI, id: string): Promise<DBFeature | undefined> {
    return new Promise((resolve, reject) => {
        let done = false;
        const sub: { unsubscribe(): void } | undefined = features(api).streamOne(id, { missions: true }).subscribe({
            next: (feature) => {
                if (done) return;
                done = true;
                // The first value can arrive before `subscribe` has returned
                queueMicrotask(() => sub?.unsubscribe());
                resolve(feature);
            },
            error: (err) => {
                done = true;
                reject(err instanceof Error ? err : new Error(String(err)));
            },
        });
    });
}

/** A Data Sync the user is subscribed to */
export interface HostMission {
    guid: string;
    name: string;
    /** The user may add to it */
    writable: boolean;
}

/** The Data Syncs of the user. The TAK-NZ fork of CloudTAK has it, the published types do not */
export interface HostMissions {
    subscribed(): Stream<HostMission[]>;
    /** GUID of the Data Sync the user made active */
    active(): string | undefined;
}

export interface PlacedPoint {
    /** [longitude, latitude] */
    position: [number, number];
    properties: Record<string, unknown>;
    creator: { uid: string; callsign: string; type: string };
}

/** The point tool: the user taps the map, and the plugin completes the marker before it is saved */
export interface HostDraw {
    placePoint(opts: {
        icon?: string;
        /** [longitude, latitude] to drop the marker at, without waiting for a tap */
        at?: [number, number];
        build: (placed: PlacedPoint) => Promise<{ properties?: Record<string, unknown>; mission?: string } | void> | { properties?: Record<string, unknown>; mission?: string } | void;
    }): Promise<void>;
    cancel(): Promise<void>;
}

export interface HostDrawTools {
    add(tool: { key: string; label: string; icon: Component; action: () => void }): void;
    remove(key: string): void;
}

/** The icons of an iconset that the app holds on this device */
export interface HostIcons {
    list(iconset: string): Promise<{ name: string; path: string }[]>;
    url(name: string): Promise<string | undefined>;
}

/** A file the server holds, as the host lists it */
export interface HostAttachment {
    hash: string;
    /** With the dot: `.jpg` */
    ext: string;
    name: string;
}
/** The files of a marker. The TAK-NZ fork of CloudTAK has it */
export interface HostAttachments {
    upload(file: Blob, opts?: { name?: string; mission?: string }): Promise<HostAttachment>;
    list(hashes: string[]): Promise<HostAttachment[]>;
    url(hash: string): Promise<string>;
    view(attachment: HostAttachment): void;
}
export const attachmentsOf = (api: PluginAPI): HostAttachments | undefined => (api as unknown as { attachments?: HostAttachments }).attachments;
/** Data packages, which the TAK-NZ fork of CloudTAK can make */
export interface HostPackages {
    download(opts: { name: string; features: HostPackageFeature[] }): Promise<number>;
    /** Absent from a host that cannot publish. The channels to choose from, by name */
    channels?(): Promise<string[]>;
    publish?(opts: { name: string; channels: string[]; features: HostPackageFeature[] }): Promise<{ uid: string; hash: string }>;
}
export interface HostPackageFeature {
    id: string;
    properties: Record<string, unknown>;
    geometry: unknown;
}
export const packagesOf = (api: PluginAPI): HostPackages | undefined => (api as unknown as { packages?: HostPackages }).packages;
export const missionsOf = (api: PluginAPI): HostMissions | undefined => (api as unknown as { missions?: HostMissions }).missions;
export const drawOf = (api: PluginAPI): HostDraw | undefined => (api as unknown as { draw?: HostDraw }).draw;
export const drawToolsOf = (api: PluginAPI): HostDrawTools | undefined => (api as unknown as { drawTools?: HostDrawTools }).drawTools;
export const iconsOf = (api: PluginAPI): HostIcons | undefined => (api as unknown as { icons?: HostIcons }).icons;

/** Whether the host can place new objects. A host without these cannot show the palette */
export function canCreate(api: PluginAPI): boolean {
    return !!(missionsOf(api) && drawOf(api) && canWrite(api));
}

/**
 * Who the user is on the TAK network, which a victim they add is credited to. The TAK-NZ fork of CloudTAK has the uid, and
 * without it only the callsign is known
 */
export async function creatorOf(api: PluginAPI): Promise<{ uid: string; callsign: string }> {
    const profile = api.profile as unknown as { creator?: () => Promise<{ uid: string; callsign: string }> };
    if (typeof profile.creator === 'function') {
        try {
            const creator = await profile.creator();
            return { uid: creator.uid, callsign: creator.callsign };
        } catch {
            // Fall through to the callsign alone
        }
    }
    let callsign = '';
    try {
        callsign = String((await api.profile.get('tak_callsign')) ?? '');
    } catch {
        // No callsign either
    }
    return { uid: '', callsign };
}

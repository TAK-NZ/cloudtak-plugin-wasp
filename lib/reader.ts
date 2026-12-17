import type { PluginAPI } from '@tak-ps/cloudtak';
import { features, missionsOf as hostMissions } from './host.ts';
import type { DBFeature } from './host.ts';
import { hasWasp, toRow } from './state.ts';
import type { WaspRow } from './state.ts';
import type { EventMission, Group } from './event-reports.ts';
import type { ServerHost } from './server.ts';
/**
 * Reads the WASP reports of Data Syncs, for the tab and the card of an Event and for the list.
 *
 * - In the app, the Data Syncs the user is subscribed to are read from the local features, which the app keeps up to date, so
 *   the reports change on screen as they come in.
 * - Any other Data Sync, and every Data Sync on the Event Board page (which has no map and no local features), is read from
 *   the server with `GET /api/marti/missions/:guid/cot`. One read is shared by every Event that holds the Data Sync, and it
 *   is repeated on a timer, because the page gets no announcements of changes.
 *
 * Both give the same `Group`, so nothing above this file knows which was used.
 */
/** How long a read of the server is used again, and how often a watched Data Sync is read again */
export const API_MAX_AGE_MS = 30_000;
export const API_POLL_MS = 60_000;
interface ApiFeature {
    id?: unknown;
    path?: unknown;
    properties?: Record<string, unknown>;
    geometry?: unknown;
}
/** The rows of the features the server returned for one Data Sync. A feature without a readable WASP report is left out */
export function rowsOfFeatures(guid: string, list: readonly ApiFeature[]): WaspRow[] {
    const rows: WaspRow[] = [];
    for (const f of list) {
        if (typeof f?.id !== 'string' || !f.properties || !hasWasp({ properties: f.properties } as unknown as DBFeature)) continue;
        const row = toRow({ id: f.id, properties: f.properties, geometry: f.geometry, mission: guid } as unknown as DBFeature);
        if (row && 'wasp' in row) rows.push({ ...row, source: { path: typeof f.path === 'string' ? f.path : '/', properties: f.properties, geometry: f.geometry } });
    }
    return rows;
}
/** The server reads, with one read per Data Sync at a time and the last answer kept for a while */
export class ApiReports {
    private server: ServerHost;
    private now: () => number;
    private cache = new Map<string, { at: number; group: Group }>();
    private inflight = new Map<string, Promise<Group>>();
    private listeners = new Set<(group: Group) => void>();
    constructor(server: ServerHost, now: () => number = Date.now) {
        this.server = server;
        this.now = now;
    }
    /** Told every time a Data Sync is read, so everything that shows it follows a change that was made here */
    subscribe(listener: (group: Group) => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    /** The last answer for a Data Sync, if any, without reading */
    cached(guid: string): Group | undefined {
        return this.cache.get(guid)?.group;
    }
    /** The reports of a Data Sync, read again when the last answer is older than `maxAge` */
    read(mission: EventMission, maxAge: number = API_MAX_AGE_MS): Promise<Group> {
        const hit = this.cache.get(mission.guid);
        if (hit && this.now() - hit.at < maxAge) return Promise.resolve({ ...hit.group, name: mission.name });
        const running = this.inflight.get(mission.guid);
        if (running) return running.then((g) => ({ ...g, name: mission.name }));
        const p = this.fetchGroup(mission).then((group) => {
            // An answer that says "not readable" or fails is kept too, so a board of many Events does not ask again at once
            this.cache.set(mission.guid, { at: this.now(), group });
            for (const listener of this.listeners) listener(group);
            return group;
        }).finally(() => this.inflight.delete(mission.guid));
        this.inflight.set(mission.guid, p);
        return p;
    }
    forget(): void {
        this.cache.clear();
    }
    private async fetchGroup(mission: EventMission): Promise<Group> {
        const group: Group = { guid: mission.guid, name: mission.name, state: 'ok', rows: [] };
        try {
            const token = await this.server.token();
            if (!token) return { ...group, state: 'error', message: 'You are not signed in' };
            const res = await this.server.fetch(`${this.server.origin().replace(/\/+$/, '')}/api/marti/missions/${encodeURIComponent(mission.guid)}/cot`, {
                headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
            });
            // The server answers 401 or 403 for a Data Sync the user is not in the channels of, and 404 for one that is gone
            if (res.status === 401 || res.status === 403 || res.status === 404) return { ...group, state: 'hidden' };
            if (!res.ok) return { ...group, state: 'error', message: `The server answered ${res.status}` };
            const body = await res.json() as { features?: ApiFeature[] };
            return { ...group, rows: rowsOfFeatures(mission.guid, Array.isArray(body.features) ? body.features : []) };
        } catch (err) {
            return { ...group, state: 'error', message: err instanceof Error ? err.message : String(err) };
        }
    }
}
/** Tells a watcher the groups of the Data Syncs it watches, in the order it gave them */
export type OnGroups = (groups: Group[]) => void;
export interface Reader {
    /** Watch the Data Syncs. The callback runs when anything changes, and once at the start. The result stops the watch */
    watch(missions: readonly EventMission[], onGroups: OnGroups): () => void;
    /** Read a Data Sync from the server again at once, after a change was sent to it. The watches follow */
    refresh?(mission: EventMission): Promise<void>;
}
/** The rows of the local features that are filed in one Data Sync */
function localRows(list: readonly DBFeature[]): Map<string, WaspRow[]> {
    const by = new Map<string, WaspRow[]>();
    for (const feature of list) {
        const row = toRow(feature);
        if (!row || !('wasp' in row) || !row.mission) continue;
        const rows = by.get(row.mission) ?? [];
        rows.push(row);
        by.set(row.mission, rows);
    }
    return by;
}
/**
 * The reader of the app: the Data Syncs the user is subscribed to are read locally, the rest over the API
 *
 * The local store keeps one row per marker UID, whatever the number of Data Syncs it is in, so a marker that two subscribed
 * Data Syncs hold shows in the one the app recorded last. A merged view counts it once either way. Only the by-Data-Sync view
 * can miss it in the other Data Sync
 */
export function appReader(api: PluginAPI, remote: ApiReports, pollMs: number = API_POLL_MS): Reader {
    return {
        refresh: async (mission) => {
            await remote.read(mission, 0);
        },
        watch(missions, onGroups) {
            let live: Map<string, WaspRow[]> | undefined;
            let subscribed: Set<string> | undefined;
            let stopped = false;
            const remoteGroups = new Map<string, Group>();
            const pending = new Set<string>();
            const emit = (): void => {
                if (stopped || !live || !subscribed) return;
                const subs = subscribed;
                onGroups(missions.map((m) => {
                    if (subs.has(m.guid)) return { guid: m.guid, name: m.name, state: 'ok' as const, rows: live?.get(m.guid) ?? [], local: true };
                    return remoteGroups.get(m.guid) ?? remote.cached(m.guid) ?? { guid: m.guid, name: m.name, state: 'loading' as const, rows: [] };
                }));
                for (const m of missions) {
                    if (subs.has(m.guid) || pending.has(m.guid) || remoteGroups.has(m.guid)) continue;
                    pending.add(m.guid);
                    void remote.read(m).then((g) => {
                        remoteGroups.set(m.guid, g);
                    }).finally(() => {
                        pending.delete(m.guid);
                        emit();
                    });
                }
            };
            const feat = features(api).stream({ filter: hasWasp, missions: true }).subscribe({
                next: (list) => { live = localRows(list); emit(); },
                error: () => { live = new Map(); emit(); },
            });
            const subs = hostMissions(api)?.subscribed().subscribe({
                next: (list) => { subscribed = new Set(list.map((m) => m.guid)); emit(); },
                error: () => { subscribed = new Set(); emit(); },
            });
            // A host that cannot tell the Data Syncs of the user has none subscribed, so everything is read over the API
            if (!subs) { subscribed = new Set(); emit(); }
            // A read made anywhere, such as after a request was resolved, shows at once
            const follow = remote.subscribe((g) => {
                if (!missions.some((m) => m.guid === g.guid)) return;
                remoteGroups.set(g.guid, g);
                emit();
            });
            const timer = setInterval(() => {
                for (const m of missions) {
                    if (subscribed?.has(m.guid)) continue;
                    void remote.read(m, pollMs / 2).then((g) => { remoteGroups.set(m.guid, g); emit(); });
                }
            }, pollMs);
            return () => {
                stopped = true;
                clearInterval(timer);
                follow();
                feat.unsubscribe();
                subs?.unsubscribe();
            };
        },
    };
}
/** The reader of the Event Board page: every Data Sync over the API */
export function boardReader(remote: ApiReports, pollMs: number = API_POLL_MS): Reader {
    return {
        refresh: async (mission) => {
            await remote.read(mission, 0);
        },
        watch(missions, onGroups) {
            let stopped = false;
            const groups = new Map<string, Group>();
            const emit = (): void => {
                if (stopped) return;
                onGroups(missions.map((m) => groups.get(m.guid) ?? remote.cached(m.guid) ?? { guid: m.guid, name: m.name, state: 'loading' as const, rows: [] }));
            };
            const load = (maxAge?: number): void => {
                for (const m of missions) {
                    void remote.read(m, maxAge).then((g) => { groups.set(m.guid, g); emit(); });
                }
            };
            const follow = remote.subscribe((g) => {
                if (!missions.some((m) => m.guid === g.guid)) return;
                groups.set(g.guid, g);
                emit();
            });
            emit();
            load();
            const timer = setInterval(() => load(pollMs / 2), pollMs);
            return () => {
                stopped = true;
                clearInterval(timer);
                follow();
            };
        },
    };
}

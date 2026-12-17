import type { EventChoice } from './source.ts';
import type { ServerHost } from './server.ts';
/**
 * The Events the user can see. For the list to offer their Data Syncs, an Event without one has no reports to show and is left out.
 * `all` keeps those too, for a place where one is made for them
 */
export async function listEvents(server: ServerHost, opts: { all?: boolean } = {}): Promise<EventChoice[]> {
    const token = await server.token();
    if (!token) return [];
    const query = new URLSearchParams({ limit: '200', page: '0', order: 'desc', sort: 'updated', filter: '' });
    const res = await server.fetch(`${server.origin().replace(/\/+$/, '')}/api/core/event?${query}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`The server answered ${res.status}`);
    const body = await res.json() as { items?: Array<{ id?: unknown; name?: unknown; active?: unknown; missions?: Array<{ guid?: unknown; name?: unknown }> }> };
    const out: EventChoice[] = [];
    for (const item of Array.isArray(body.items) ? body.items : []) {
        if (typeof item.id !== 'string' || typeof item.name !== 'string') continue;
        const missions = (item.missions ?? []).filter((m): m is { guid: string; name: string } => typeof m?.guid === 'string' && typeof m?.name === 'string');
        if (missions.length || opts.all) out.push({ id: item.id, name: item.name, active: item.active !== false, missions });
    }
    return out;
}

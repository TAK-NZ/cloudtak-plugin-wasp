import type { PluginAPI } from '@tak-ps/cloudtak';
import { callsignOf, changeFeature, resolveChange } from './edit.ts';
import type { ServerHost } from './server.ts';
import type { WaspRow } from './state.ts';
import { EditError } from './wire.ts';
/**
 * Resolve a request of a report that is not a marker of this device: one read over the API, such as a report of a Data Sync the
 * user is not subscribed to, or any report on the Event Board page, which has no map. The report is changed the way a marker
 * on the map is, and the copy is sent to its Data Sync with `PUT /api/marti/missions/:guid/cot`, which the server sends on the
 * user's TAK connection and checks the user's role for, so a user who may not add to the Data Sync is refused there
 */
export async function resolveRequestOverApi(api: PluginAPI, host: ServerHost, mission: string, row: WaspRow, requestUid: string): Promise<void> {
    if (!row.source) throw new EditError('This report cannot be changed from here');
    const changed = changeFeature({ id: row.id, path: row.source.path, properties: row.source.properties, geometry: row.source.geometry }, resolveChange(requestUid), await callsignOf(api));
    const token = await host.token();
    if (!token) throw new EditError('You are not signed in');
    let res: Response;
    try {
        res = await host.fetch(`${host.origin().replace(/\/+$/, '')}/api/marti/missions/${encodeURIComponent(mission)}/cot`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ features: [{ id: changed.id, type: 'Feature', path: changed.path, properties: changed.properties, geometry: changed.geometry }] }),
        });
    } catch {
        throw new EditError('The server could not be reached');
    }
    if (res.ok) return;
    if (res.status === 401 || res.status === 403) throw new EditError('You may not change this Data Sync');
    let message = '';
    try {
        message = String(((await res.json()) as { message?: unknown }).message ?? '');
    } catch {
        // No readable body
    }
    throw new EditError(message || `The server answered ${res.status}`);
}

import type { PluginAPI } from '@tak-ps/cloudtak';
import type { EventMission } from './event-reports.ts';
import type { Reader } from './reader.ts';
import { resolveRequestOverApi } from './resolve-remote.ts';
import type { ServerHost } from './server.ts';
import type { WaspRow } from './state.ts';
import { EditError } from './wire.ts';
/**
 * Resolve a request of a report read over the API, on the copy the Data Sync has now. The copy on screen can be a minute old, and
 * sending it back would put back whatever a team added to the report since. So the Data Sync is read again first, the request is
 * resolved on that copy, and the Data Sync is read once more so everything that shows it follows. A report that is gone by then is
 * not sent, and a request that someone resolved meanwhile is refused as already resolved
 */
export async function resolveOnFreshCopy(opts: {
    api: PluginAPI;
    reader: Reader;
    host: ServerHost;
    mission: EventMission;
    /** The report as the reader has it, called after the read */
    findRow: () => WaspRow | undefined;
    requestUid: string;
}): Promise<void> {
    await opts.reader.refresh?.(opts.mission);
    const row = opts.findRow();
    if (!row) throw new EditError('This report is no longer in the Data Sync');
    await resolveRequestOverApi(opts.api, opts.host, opts.mission.guid, row, opts.requestUid);
    await opts.reader.refresh?.(opts.mission);
}

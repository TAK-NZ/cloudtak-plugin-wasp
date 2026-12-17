import { h } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { IconHomeSearch } from '@tabler/icons-vue';
import WaspEventTab from './WaspEventTab.vue';
import { missionsOf } from './event-reports.ts';
import { openReport } from './openReport.ts';
import type { Reader } from './reader.ts';
import { wrap } from './wrap.ts';
import { EVENT_TAB_KEY } from './constants.ts';
type EventProp = { id: string; name: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
/**
 * The parts of the plugin on the Event Board and on the page of an Event: the WASP tab, and the row on the card that follows.
 * Used by the app and by the Event Board page, each with its own reader. Returns what takes them off again
 *
 * An Event is offered the tab only when it has Data Syncs, so a CloudTAK that does not pass them to the plugin has none
 */
export function addEventParts(api: PluginAPI, reader: Reader): () => void {
    const open = (id: string): void => openReport(api, id);
    api.eventTabs.add({
        key: EVENT_TAB_KEY,
        label: 'WASP',
        icon: IconHomeSearch,
        match: (event) => missionsOf(event as EventProp).length > 0,
        component: wrap<EventProp>('WaspEventTab', 'event', (event) => h(WaspEventTab, { reader, event, open })),
    });
    return () => {
        try {
            api.eventTabs.remove(EVENT_TAB_KEY);
        } catch {
            // Already removed
        }
    };
}

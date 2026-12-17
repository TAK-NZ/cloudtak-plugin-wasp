import { h } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { IconHomeSearch } from '@tabler/icons-vue';
import WaspCardRow from './WaspCardRow.vue';
import WaspEventRequests from './WaspEventRequests.vue';
import WaspEventTab from './WaspEventTab.vue';
import { missionsOf } from './event-reports.ts';
import { openReport } from './openReport.ts';
import type { Reader } from './reader.ts';
import { wrap } from './wrap.ts';
import { EVENT_TAB_KEY } from './constants.ts';
type EventProp = { id: string; name: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
/**
 * The parts of the plugin on the Event Board and on the page of an Event: the WASP tab, and the row on the card of an Event.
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
        component: wrap<EventProp>('WaspEventTab', 'event', (event) => h(WaspEventTab, { api, reader, event, open })),
    });
    // A CloudTAK with the tab but not the row of a card keeps the tab
    let removeRow = (): void => undefined;
    try {
        api.eventCardRows.add({
            key: EVENT_TAB_KEY,
            match: (event) => missionsOf(event as EventProp).length > 0,
            component: wrap<EventProp>('WaspEventCardRow', 'event', (event) => h(WaspCardRow, { reader, event })),
        });
        removeRow = () => api.eventCardRows.remove(EVENT_TAB_KEY);
    } catch (err) {
        console.warn('[wasp] This CloudTAK cannot add a row to the card of an Event', err);
    }
    // The requests in the Details of the Event, where the person running it looks first. A CloudTAK without sections keeps the rest
    let removeSection = (): void => undefined;
    try {
        api.eventSections.add({
            key: EVENT_TAB_KEY,
            match: (event) => missionsOf(event as EventProp).length > 0,
            component: wrap<EventProp>('WaspEventRequests', 'event', (event) => h(WaspEventRequests, { api, reader, event, onOpen: open })),
        });
        removeSection = () => api.eventSections.remove(EVENT_TAB_KEY);
    } catch (err) {
        console.warn('[wasp] This CloudTAK cannot add a section to the Details of an Event', err);
    }
    return () => {
        for (const remove of [() => api.eventTabs.remove(EVENT_TAB_KEY), removeRow, removeSection]) {
            try {
                remove();
            } catch {
                // Already removed
            }
        }
    };
}

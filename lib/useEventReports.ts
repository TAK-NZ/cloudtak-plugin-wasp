import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { Ref } from 'vue';
import { mergeGroups, summarise, unreadable } from './event-reports.ts';
import type { EventMission, Group } from './event-reports.ts';
import type { Reader } from './reader.ts';
/** The reports of the Data Syncs of an Event, kept up to date while the component is there. It follows the Data Syncs when they change */
export function useEventReports(reader: Reader, missions: Ref<EventMission[]>) {
    const groups = ref<Group[]>([]);
    let stop: (() => void) | undefined;
    const key = computed(() => missions.value.map((m) => `${m.guid}=${m.name}`).join('|'));
    watch(key, () => {
        stop?.();
        groups.value = missions.value.map((m) => ({ guid: m.guid, name: m.name, state: 'loading' as const, rows: [] }));
        stop = missions.value.length ? reader.watch(missions.value, (next) => { groups.value = next; }) : undefined;
    }, { immediate: true });
    onBeforeUnmount(() => stop?.());
    const merged = computed(() => mergeGroups(groups.value));
    const summary = computed(() => summarise(merged.value.map((m) => m.row)));
    const unread = computed(() => unreadable(groups.value));
    /** Nothing is known yet: every Data Sync is still loading */
    const loading = computed(() => groups.value.length > 0 && groups.value.every((g) => g.state === 'loading'));
    return { groups, merged, summary, unread, loading };
}

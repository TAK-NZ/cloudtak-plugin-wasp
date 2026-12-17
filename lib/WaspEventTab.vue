<template>
    <div class='wasp-report px-2 py-2'>
        <div class='d-flex align-items-center gap-2 mb-2 flex-wrap'>
            <span class='small text-secondary'>Show</span>
            <div
                class='btn-group'
                role='group'
                aria-label='Show'
            >
                <button
                    type='button'
                    class='btn btn-sm'
                    :class='mode === "merged" ? "btn-primary" : "btn-outline-secondary"'
                    :aria-pressed='mode === "merged"'
                    @click='saveSetting(MODE_KEY, "merged")'
                >
                    Merged
                </button>
                <button
                    type='button'
                    class='btn btn-sm'
                    :class='mode === "by" ? "btn-primary" : "btn-outline-secondary"'
                    :aria-pressed='mode === "by"'
                    @click='saveSetting(MODE_KEY, "by")'
                >
                    By Data Sync
                </button>
            </div>
            <span
                class='ms-auto small text-secondary'
                v-text='missions.length === 1 ? "1 Data Sync" : `${missions.length} Data Syncs`'
            />
        </div>
        <TablerInlineAlert
            v-if='unread.hidden'
            class='mb-2'
            severity='warning'
            :title='`${unread.hidden} of ${unread.total} Data Syncs not visible to you`'
            description='You are not in their channels, so their reports are not counted.'
        />
        <TablerInlineAlert
            v-if='unread.error'
            class='mb-2'
            severity='warning'
            :title='`${unread.error} of ${unread.total} Data Syncs could not be read`'
            description='Their reports are not counted. They are read again shortly.'
        />
        <!-- Where the person who looks at the reports of an Event looks for what is asked of them, and can resolve it -->
        <WaspEventRequests
            :api='api'
            :reader='reader'
            :event='event'
            @open='open'
        />
        <!-- On the Event Board page the app has no page for a report, so it opens over the Event, as a checklist does -->
        <WaspReportDialog
            v-if='dialogId'
            :id='dialogId'
            :api='api'
            :reader='reader'
            :event='event'
            @close='dialogId = undefined'
        />
        <TablerLoading
            v-if='loading'
            desc='Loading WASP reports'
        />
        <div
            v-else-if='!merged.length && unread.loading === 0'
            class='text-center text-secondary py-4'
        >
            No WASP reports in the Data Syncs of this Event.
        </div>
        <template v-else>
            <WaspSummary
                :title='mode === "merged" ? "Reports of the Event" : "Total, each report once"'
                :summary='summary'
            />
            <template v-if='mode === "merged"'>
                <input
                    v-model='search'
                    class='form-control mb-2'
                    type='search'
                    placeholder='Search callsign, notes or hazards'
                    aria-label='Search WASP reports'
                >
                <div
                    class='d-flex flex-wrap gap-2 mb-2'
                    role='group'
                    aria-label='Filters'
                >
                    <button
                        v-for='f in FILTERS_HERE'
                        :key='f.key'
                        type='button'
                        class='btn btn-sm'
                        :class='selected.has(f.key) ? "btn-primary" : "btn-outline-secondary"'
                        :aria-pressed='selected.has(f.key)'
                        :title='filterHint(f.key, counts[f.key])'
                        @click='toggle(f.key)'
                    >
                        {{ f.label }} <span class='opacity-75 ms-1'>{{ counts[f.key] }}</span>
                    </button>
                    <button
                        v-if='selected.size'
                        type='button'
                        class='btn btn-sm btn-link'
                        @click='selected = new Set()'
                    >
                        Clear
                    </button>
                </div>
                <div
                    v-if='!shown.length'
                    class='text-center text-secondary py-3'
                >
                    Nothing matches the filter.
                </div>
                <WaspReportCard
                    v-for='item in shown'
                    :key='item.row.id'
                    :row='item.row'
                    :now='now'
                    :data-sync='missions.length > 1 ? dataSyncOf(item.row.mission ?? item.missions[0]) : undefined'
                    @open='openHere'
                />
            </template>
            <template v-else>
                <div
                    v-for='group in groups'
                    :key='group.guid'
                    class='card mb-2'
                >
                    <button
                        type='button'
                        class='wasp-fold px-3 d-flex align-items-center gap-2 py-2'
                        :aria-expanded='isOpen(group)'
                        :disabled='group.state !== "ok"'
                        @click='toggleOpen(group.guid)'
                    >
                        <component
                            :is='isOpen(group) ? IconChevronDown : IconChevronRight'
                            :size='18'
                            stroke='1.5'
                            class='flex-shrink-0'
                        />
                        <DataSyncBadge
                            :guid='group.guid'
                            :name='group.name'
                        />
                        <span
                            class='ms-auto small text-secondary text-end'
                            v-text='groupLine(group)'
                        />
                    </button>
                    <div
                        v-if='group.state === "hidden"'
                        class='card-body py-2 small text-secondary'
                    >
                        Not visible to you. You are not in its channels.
                    </div>
                    <div
                        v-else-if='group.state === "error"'
                        class='card-body py-2 small text-secondary'
                    >
                        Could not be read now.
                    </div>
                    <div
                        v-else-if='isOpen(group)'
                        class='card-body py-2 pb-0'
                    >
                        <div
                            v-if='!group.rows.length'
                            class='small text-secondary pb-2'
                        >
                            No WASP reports in this Data Sync.
                        </div>
                        <WaspReportCard
                            v-for='row in sorted(group.rows)'
                            :key='row.id'
                            :row='row'
                            :now='now'
                            @open='openHere'
                        />
                    </div>
                </div>
                <div
                    v-if='shared'
                    class='small text-secondary'
                >
                    A report that is in two Data Syncs shows in each group and is counted once in the total.
                </div>
            </template>
        </template>
    </div>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerInlineAlert, TablerLoading } from '@tak-ps/vue-tabler';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-vue';
import DataSyncBadge from './DataSyncBadge.vue';
import WaspEventRequests from './WaspEventRequests.vue';
import WaspReportDialog from './WaspReportDialog.vue';
import WaspReportCard from './WaspReportCard.vue';
import WaspSummary from './WaspSummary.vue';
import { missionsOf, summarise, summaryLine } from './event-reports.ts';
import type { Group } from './event-reports.ts';
import { FILTERS, filterHint, matches, passes } from './filters.ts';
import type { FilterKey } from './filters.ts';
import { useNow } from './now.ts';
import type { Reader } from './reader.ts';
import { saveSetting, useSetting } from './settings.ts';
import type { WaspRow } from './state.ts';
import { useEventReports } from './useEventReports.ts';
import { hasReportPage } from './openReport.ts';
/** How the Event shows its reports, kept on this device */
const MODE_KEY = 'event-mode';
/** My Markers needs to know who the user is, which the page of an Event does not look up */
const FILTERS_HERE = FILTERS.filter((f) => f.key !== 'mine');
/** The WASP tab on the page of an Event: the reports of its Data Syncs, merged or one Data Sync at a time */
const props = defineProps<{
    api: PluginAPI;
    reader: Reader;
    event: { id: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
    /** Open the page of a report */
    open: (id: string) => void;
}>();
const missions = computed(() => missionsOf(props.event));
/** The report that is open in the dialog, which is on the Event Board page where the app has no page for it */
const dialogId = ref<string | undefined>();
function openHere(id: string): void {
    if (hasReportPage(props.api)) props.open(id);
    else dialogId.value = id;
}
const { groups, merged, summary, unread, loading } = useEventReports(props.reader, missions);
const mode = useSetting<'merged' | 'by'>(MODE_KEY, 'merged');
const now = useNow();
const search = ref('');
const selected = ref<Set<FilterKey>>(new Set());
const dataSyncOf = (guid: string | undefined) => {
    const m = missions.value.find((x) => x.guid === guid);
    return m ? { guid: m.guid, name: m.name } : undefined;
};
const shown = computed(() => {
    const q = search.value.trim().toLowerCase();
    return merged.value.filter(({ row }) => {
        if (!passes(selected.value, row.wasp)) return false;
        if (!q) return true;
        return [row.callsign, row.wasp.notes, row.wasp.hazards].some((t) => t?.toLowerCase().includes(q));
    });
});
const counts = computed(() => {
    const out = {} as Record<FilterKey, number>;
    for (const f of FILTERS_HERE) out[f.key] = merged.value.filter(({ row }) => matches(f.key, row.wasp)).length;
    return out;
});
function toggle(key: FilterKey) {
    const next = new Set(selected.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selected.value = next;
}
/** The groups the user opened or closed. Until they choose, the first Data Sync with reports is open */
const opened = ref<Map<string, boolean>>(new Map());
const firstOpen = computed(() => groups.value.find((g) => g.state === 'ok' && g.rows.length)?.guid);
const isOpen = (group: Group): boolean => group.state === 'ok' && (opened.value.get(group.guid) ?? group.guid === firstOpen.value);
function toggleOpen(guid: string) {
    const group = groups.value.find((g) => g.guid === guid);
    if (!group) return;
    opened.value = new Map(opened.value).set(guid, !isOpen(group));
}
const sorted = (rows: WaspRow[]): WaspRow[] => [...rows].sort((a, b) => (b.wasp.updated?.getTime() ?? 0) - (a.wasp.updated?.getTime() ?? 0));
function groupLine(group: Group): string {
    if (group.state === 'loading') return 'Reading...';
    if (group.state !== 'ok') return '';
    return summaryLine(summarise(group.rows)) || 'No reports';
}
/** At least one report is in more than one Data Sync, which is why the groups can add up to more than the total */
const shared = computed(() => merged.value.some((m) => m.missions.length > 1));
</script>

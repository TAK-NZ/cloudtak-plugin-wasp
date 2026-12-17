<template>
    <div
        v-if='line'
        class='wasp-card-row pt-2'
        :title='title'
    >
        <div class='d-flex align-items-start gap-2'>
            <IconHomeSearch
                :size='16'
                stroke='1.5'
                class='text-secondary flex-shrink-0 mt-1'
            />
            <div class='small'>
                <div :class='{ "text-secondary": muted }'>
                    <span class='fw-bold'>WASP</span> {{ line }}
                </div>
                <div
                    v-if='note'
                    class='text-warning'
                    v-text='note'
                />
            </div>
        </div>
        <div
            v-if='requestTotal'
            class='wasp-card-progress ps-4 pt-1'
            :title='`${summary.closedRequests} of ${requestTotal} requests resolved`'
        >
            <WaspProgress
                :done='summary.closedRequests'
                :total='requestTotal'
                label='Requests resolved'
            />
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed } from 'vue';
import { IconHomeSearch } from '@tabler/icons-vue';
import WaspProgress from './WaspProgress.vue';
import { missionsOf, summaryLine } from './event-reports.ts';
import type { Reader } from './reader.ts';
import { useEventReports } from './useEventReports.ts';
/**
 * The row of the WASP reports on the card of an Event: `12 structures · 3 live victims · 2 open requests`, merged over its
 * Data Syncs. Nothing is drawn while the Data Syncs are read, or when they hold no reports, so a card does not jump or say 0.
 * A Data Sync the user cannot read is said, never counted as zero
 */
const props = defineProps<{
    reader: Reader;
    /** The Event of the card */
    event: { id: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
}>();
const missions = computed(() => missionsOf(props.event));
const { summary, unread, loading } = useEventReports(props.reader, missions);
const readAny = computed(() => unread.value.total > unread.value.hidden + unread.value.error + unread.value.loading);
/** Nothing of the Event could be read: every Data Sync is hidden or failed */
const none = computed(() => unread.value.total > 0 && unread.value.hidden + unread.value.error === unread.value.total);
const line = computed(() => {
    if (loading.value) return '';
    if (none.value) return unread.value.hidden ? 'Data Syncs not visible to you' : 'Data Syncs could not be read';
    if (!readAny.value) return '';
    return summaryLine(summary.value);
});
const muted = computed(() => none.value);
const note = computed(() => {
    if (none.value || !line.value) return '';
    const parts: string[] = [];
    if (unread.value.hidden) parts.push(`${unread.value.hidden} of ${unread.value.total} Data Syncs not visible to you`);
    if (unread.value.error) parts.push(`${unread.value.error} of ${unread.value.total} Data Syncs could not be read`);
    return parts.join(', ');
});
/** How many requests there are, resolved or not: the bar is how many of them are resolved */
const requestTotal = computed(() => summary.value.openRequests + summary.value.closedRequests);
const title = computed(() => `${summary.value.reports} WASP reports in the Data Syncs of the Event, each counted once`);
</script>

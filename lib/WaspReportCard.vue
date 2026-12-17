<template>
    <button
        type='button'
        class='card mb-2 text-start w-100'
        @click='emit("open", row.id)'
    >
        <div class='card-body py-2 px-3'>
            <div class='d-flex align-items-center gap-2 flex-wrap'>
                <span
                    v-if='row.wasp.fields.damageLevel'
                    class='badge text-white'
                    :style='`background-color: ${damageOf(row.wasp.fields.damageLevel).colour}`'
                    v-text='damageOf(row.wasp.fields.damageLevel).title'
                />
                <span
                    class='fw-bold'
                    :title='row.wasp.createdOffline ? "ID issued by the device (no WASP ID service)" : undefined'
                    v-text='row.callsign'
                />
                <span
                    v-if='kindText(row.wasp)'
                    class='text-secondary small'
                    v-text='kindText(row.wasp)'
                />
                <DataSyncBadge
                    v-if='dataSync'
                    :guid='dataSync.guid'
                    :name='dataSync.name'
                />
                <span
                    class='ms-auto text-secondary small'
                    v-text='meta ?? ago(row.wasp.updated, now)'
                />
            </div>
            <div
                v-if='searchStatus(row.wasp, now)'
                class='small fw-bold mt-1'
                :style='`color: ${searchStatus(row.wasp, now)?.colour}`'
                v-text='searchStatus(row.wasp, now)?.text'
            />
            <div
                v-if='row.wasp.counts && (row.wasp.counts.confirmedVictims || row.wasp.counts.potentialVictims || row.wasp.counts.confirmedCasualties || row.wasp.counts.potentialCasualties)'
                class='small mt-1'
            >
                Victims {{ row.wasp.counts.confirmedVictims }} / {{ row.wasp.counts.potentialVictims }},
                casualties {{ row.wasp.counts.confirmedCasualties }} / {{ row.wasp.counts.potentialCasualties }}
            </div>
            <div
                v-for='(request, i) in shownRequests'
                :key='i'
                class='small mt-1 d-flex align-items-baseline gap-1'
            >
                <span class='badge bg-orange-lt flex-shrink-0'>Request</span>
                <span class='text-break'>
                    <span v-text='request.title' />
                    <span
                        v-if='request.detail'
                        class='text-secondary'
                        v-text='` - ${request.detail}`'
                    />
                    <span
                        v-if='request.from'
                        class='text-secondary'
                        v-text='` (for ${request.from})`'
                    />
                </span>
            </div>
            <div
                v-if='moreRequests'
                class='small text-secondary mt-1'
                v-text='`and ${moreRequests} more open ${moreRequests === 1 ? "request" : "requests"}`'
            />
            <div
                v-if='row.wasp.hazards'
                class='small text-warning mt-1 text-truncate'
                v-text='`Hazards: ${row.wasp.hazards}`'
            />
            <div
                v-if='row.wasp.notes'
                class='small text-secondary mt-1 text-truncate'
                v-text='row.wasp.notes'
            />
        </div>
    </button>
</template>
<script setup lang='ts'>
import { computed } from 'vue';
import DataSyncBadge from './DataSyncBadge.vue';
import { ago, damageOf, typeLabel } from './labels.ts';
import { openRequestList } from './requests.ts';
import { searchStatus } from './search.ts';
import type { WaspObject } from './schema.ts';
import type { WaspRow } from './state.ts';
/** One WASP report as a card of a list: the list of the plugin and the tab of an Event show the same card */
const props = defineProps<{
    row: WaspRow;
    now: number;
    /** What the right of the first line says instead of how long ago the report changed, such as the distance */
    meta?: string;
    /** The Data Sync of the report, shown when a list holds the reports of several */
    dataSync?: { guid: string; name: string };
}>();
const emit = defineEmits<{ open: [id: string] }>();
/** The open requests are listed, as a list that only counts them would not say what is asked for. A report with many says how many more */
const MAX_REQUESTS = 3;
const open = computed(() => openRequestList(props.row.wasp));
const shownRequests = computed(() => open.value.slice(0, MAX_REQUESTS));
const moreRequests = computed(() => Math.max(0, open.value.length - MAX_REQUESTS));
/** The damage badge already says it is a structure, so a structure is named only when it is a multi residence */
function kindText(wasp: WaspObject): string {
    if (wasp.kind === 'structure' && wasp.fields.damageLevel) return wasp.fields.type === 'RESIDENTIAL_MULTI' ? typeLabel(wasp) : '';
    return typeLabel(wasp);
}
</script>

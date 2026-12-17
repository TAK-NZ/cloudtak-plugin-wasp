<template>
    <TablerModal size='xl'>
        <div class='modal-status bg-orange' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='emit("close")'
        />
        <div class='modal-header text-body d-flex align-items-center gap-2'>
            <div
                class='modal-title text-break flex-grow-1'
                v-text='row ? row.callsign : "WASP report"'
            />
            <span
                v-if='where'
                class='small text-secondary'
                role='status'
                v-text='where'
            />
            <a
                class='btn btn-sm me-4'
                :href='mapPath'
                target='_blank'
                rel='noopener'
                title='Open this report on the map, in the app'
                @click='onMap'
            >Open on the map</a>
        </div>
        <div class='modal-body text-body'>
            <TablerLoading
                v-if='loading'
                desc='Loading the report'
            />
            <div
                v-else-if='!row'
                class='text-center text-secondary py-4'
            >
                This report is no longer in the Data Syncs of the Event.
            </div>
            <WaspReport
                v-else
                :id='row.id'
                :api='api'
                :report='row.wasp'
                :coordinates='row.coordinates'
                :icon='row.icon'
                :attachments='row.attachments'
                :mission='row.mission'
                :embedded='true'
                :readonly='true'
                :resolver='resolver'
            />
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerLoading, TablerModal } from '@tak-ps/vue-tabler';
import WaspReport from './WaspReport.vue';
import { missionsOf } from './event-reports.ts';
import type { Reader } from './reader.ts';
import { resolveOnFreshCopy } from './resolve-fresh.ts';
import { server } from './server.ts';
import { openOnMap } from './map-link.ts';
import { useEventReports } from './useEventReports.ts';
/**
 * A WASP report over the Event Board, in a wide dialog, as ExCheck shows a checklist: its Structure, Search, Requests and Victims
 * from the report the page already read, with a link to open it on the map. The page has no marker of the report, so it cannot be
 * changed here, except that a request can be resolved: that goes to the Data Sync over the API, on the copy it has now
 */
const props = defineProps<{
    api: PluginAPI;
    reader: Reader;
    event: { id: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
    /** The ID of the report */
    id: string;
}>();
const emit = defineEmits<{ close: [] }>();
const missions = computed(() => missionsOf(props.event));
const { merged, loading } = useEventReports(props.reader, missions);
const row = computed(() => merged.value.find((m) => m.row.id === props.id)?.row);
/** The page of the report in the app, which opens in a new tab */
const mapPath = computed(() => `/cot/${encodeURIComponent(props.id)}`);
/** What the last click on Open on the map did, when it was not to open a new tab */
const where = ref('');
/**
 * Open the report in a map tab that is already open, when there is one, and in a new tab when there is not. A click with a modifier
 * key, or a middle click, is left to the browser, which opens the link as it was asked
 */
async function onMap(event: MouseEvent): Promise<void> {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    where.value = '';
    if (await openOnMap(props.id) === 'reused') {
        where.value = 'Opened in your map tab';
        setTimeout(() => { where.value = ''; }, 8000);
    }
}
async function resolver(requestUid: string): Promise<void> {
    const guid = row.value?.mission;
    if (!guid) throw new Error('This report is not in a Data Sync');
    await resolveOnFreshCopy({
        api: props.api,
        reader: props.reader,
        host: server,
        mission: { guid, name: missions.value.find((m) => m.guid === guid)?.name ?? guid },
        findRow: () => merged.value.find((m) => m.row.id === props.id)?.row,
        requestUid,
    });
}
</script>

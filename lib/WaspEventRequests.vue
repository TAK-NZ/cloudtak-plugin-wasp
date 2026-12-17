<template>
    <PropertySection
        v-if='requests.length'
        class='wasp-report'
        label='WASP Requests'
        :count='open.length'
    >
        <template #actions>
            <button
                v-if='resolved.length'
                type='button'
                class='btn btn-sm btn-link'
                :aria-pressed='showResolved'
                @click='showResolved = !showResolved'
            >
                {{ showResolved ? 'Hide resolved' : `Show resolved (${resolved.length})` }}
            </button>
        </template>
        <div
            v-if='!open.length'
            class='small text-secondary pb-2'
        >
            No open requests.
        </div>
        <div
            v-for='request in shown'
            :key='keyOf(request)'
            class='card mb-2'
        >
            <div class='card-body py-2 px-3'>
                <div class='d-flex gap-2'>
                    <IconCircleCheck
                        v-if='request.resolved'
                        :size='22'
                        stroke='1.5'
                        class='text-green flex-shrink-0 mt-1'
                    />
                    <IconAlertTriangle
                        v-else
                        :size='22'
                        stroke='1.5'
                        class='text-orange flex-shrink-0 mt-1'
                    />
                    <div
                        class='flex-grow-1'
                        style='min-width: 0'
                    >
                        <div
                            class='fw-bold text-break'
                            :class='{ "text-decoration-line-through": request.resolved }'
                            v-text='request.title'
                        />
                        <div
                            v-if='request.detail'
                            class='small text-break'
                            v-text='request.detail'
                        />
                        <div class='small text-secondary d-flex flex-wrap align-items-center gap-1 mt-1'>
                            <button
                                type='button'
                                class='btn btn-link p-0 small'
                                :title='`Open ${request.callsign}`'
                                @click='openHere(request.reportId)'
                                v-text='request.callsign'
                            />
                            <DataSyncBadge
                                v-if='missions.length > 1 && dataSyncOf(request.mission)'
                                :guid='request.mission ?? ""'
                                :name='dataSyncOf(request.mission)?.name ?? ""'
                            />
                            <span v-if='request.from'>for {{ request.from }}</span>
                            <span v-if='request.requested'>requested {{ ago(request.requested, now) }}</span>
                        </div>
                        <div
                            v-if='confirming === keyOf(request) && !request.resolved'
                            class='mt-2'
                        >
                            <div class='small mb-1'>
                                Mark this request as resolved by you? It is sent to everyone who has this marker.
                            </div>
                            <div class='btn-list'>
                                <button
                                    type='button'
                                    class='btn btn-primary btn-sm'
                                    :disabled='!!saving'
                                    @click='resolve(request)'
                                >
                                    {{ saving === keyOf(request) ? 'Resolving' : 'Resolve' }}
                                </button>
                                <button
                                    type='button'
                                    class='btn btn-sm'
                                    :disabled='!!saving'
                                    @click='confirming = undefined'
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                        <div
                            v-if='error && confirming === keyOf(request)'
                            class='small text-danger mt-1'
                            v-text='error'
                        />
                    </div>
                    <div
                        v-if='!request.resolved && canResolve(request) && confirming !== keyOf(request)'
                        class='flex-shrink-0 align-self-center'
                    >
                        <button
                            type='button'
                            class='btn btn-sm'
                            @click='ask(request)'
                        >
                            Resolve
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <WaspReportDialog
            v-if='dialogId'
            :id='dialogId'
            :api='api'
            :reader='reader'
            :event='event'
            @close='dialogId = undefined'
        />
    </PropertySection>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-vue';
import PropertySection from '../../../src/components/CloudTAK/util/PropertySection.vue';
import DataSyncBadge from './DataSyncBadge.vue';
import WaspReportDialog from './WaspReportDialog.vue';
import { hasReportPage } from './openReport.ts';
import { resolveRequest } from './edit.ts';
import { resolveOnFreshCopy } from './resolve-fresh.ts';
import { server } from './server.ts';
import { missionsOf } from './event-reports.ts';
import { canWrite } from './host.ts';
import { ago } from './labels.ts';
import { useNow } from './now.ts';
import type { Reader } from './reader.ts';
import { eventRequests } from './requests.ts';
import type { EventRequest } from './requests.ts';
import { useEventReports } from './useEventReports.ts';
/**
 * The requests of the reports of an Event, in the Details of the Event: what each asks for, the report it is on, and a button to
 * resolve it. ATAK's WASP has requests for a team to fill, and the person running an Event wants them in one place. Open ones
 * first, the one that has waited longest at the top
 */
const props = defineProps<{
    api: PluginAPI;
    reader: Reader;
    event: { id: string; missions?: ReadonlyArray<{ guid: string; name: string }> };
}>();
const emit = defineEmits<{ open: [id: string] }>();
/** The report that is open in the dialog, which is on the Event Board page where the app has no page for it */
const dialogId = ref<string | undefined>();
function openHere(id: string): void {
    if (hasReportPage(props.api)) emit('open', id);
    else dialogId.value = id;
}
const missions = computed(() => missionsOf(props.event));
const { groups, merged } = useEventReports(props.reader, missions);
const now = useNow();
const requests = computed<EventRequest[]>(() => eventRequests(merged.value.map((m) => m.row)));
const open = computed(() => requests.value.filter((r) => !r.resolved));
const resolved = computed(() => requests.value.filter((r) => r.resolved));
const showResolved = ref(false);
const shown = computed(() => (showResolved.value ? requests.value : open.value));
const keyOf = (r: EventRequest): string => `${r.reportId}:${r.uid ?? r.title}`;
const dataSyncOf = (guid: string | undefined) => missions.value.find((m) => m.guid === guid);
const rowOf = (r: EventRequest) => merged.value.find((m) => m.row.id === r.reportId)?.row;
/** The report is a marker of this device: it was read from the local features of a Data Sync the user is subscribed to */
const isLocal = (r: EventRequest): boolean => groups.value.some((g) => g.local && g.guid === r.mission);
/**
 * A request can be resolved from here when its report can be changed: as a marker of this device when the app can change
 * markers, and over the API for a report read from the server, which has the feature to change. The server checks the role
 * of the user in the Data Sync
 */
function canResolve(r: EventRequest): boolean {
    if (!r.uid || r.resolved) return false;
    return isLocal(r) ? canWrite(props.api) : !!rowOf(r)?.source && !!r.mission;
}
const confirming = ref<string | undefined>();
const saving = ref<string | undefined>();
const error = ref('');
function ask(r: EventRequest) {
    error.value = '';
    confirming.value = keyOf(r);
}
async function resolve(r: EventRequest) {
    if (!r.uid || saving.value) return;
    saving.value = keyOf(r);
    error.value = '';
    try {
        if (isLocal(r)) {
            await resolveRequest(props.api, r.reportId, r.uid);
        } else if (r.mission) {
            await resolveOnFreshCopy({
                api: props.api,
                reader: props.reader,
                host: server,
                mission: { guid: r.mission, name: dataSyncOf(r.mission)?.name ?? r.mission },
                findRow: () => rowOf(r),
                requestUid: r.uid,
            });
        }
        confirming.value = undefined;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    } finally {
        saving.value = undefined;
    }
}
</script>

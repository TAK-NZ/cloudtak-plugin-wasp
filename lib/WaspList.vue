<template>
    <MenuTemplate
        name='WASP Reports'
        class='wasp-report'
    >
        <template #buttons>
            <TablerIconButton
                title='Export'
                :class='{ active: exporting }'
                @click='exporting = !exporting'
            >
                <IconDownload
                    :size='32'
                    stroke='1'
                />
            </TablerIconButton>
            <TablerIconButton
                title='Settings'
                @click='router.push({ name: SETTINGS_ROUTE })'
            >
                <IconSettings
                    :size='32'
                    stroke='1'
                />
            </TablerIconButton>
        </template>
        <TablerLoading
            v-if='loading'
            desc='Loading WASP reports'
        />
        <TablerAlert
            v-else-if='error'
            :err='error'
        />
        <template v-else>
            <div
                class='card card-body py-2 mb-2'
                style='flex: none; height: auto'
            >
                <WaspSourcePicker
                    :source='source'
                    :label='sourceLabel'
                    :events='events'
                    :subscribed='subscribedList'
                    @update:source='source = $event'
                />
                <div
                    v-if='resolved.missing'
                    class='small text-warning mt-2'
                >
                    This Event is no longer there, so everything on the map is shown.
                </div>
                <template v-if='scope'>
                    <div class='d-flex flex-wrap gap-1 mt-2'>
                        <span
                            v-for='group in reports.groups.value'
                            :key='group.guid'
                            :class='{ "opacity-50": group.state === "hidden" || group.state === "error" }'
                        >
                            <DataSyncBadge
                                :guid='group.guid'
                                :name='group.state === "hidden" ? `${group.name}, not visible` : group.name'
                            />
                        </span>
                    </div>
                    <div class='d-flex align-items-center gap-2 mt-2'>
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
                    </div>
                </template>
            </div>
            <TablerInlineAlert
                v-if='scope && reports.unread.value.hidden'
                class='mb-2'
                severity='warning'
                :title='`${reports.unread.value.hidden} of ${reports.unread.value.total} Data Syncs not visible to you`'
                description='You are not in their channels, so their reports are not counted.'
            />
            <TablerInlineAlert
                v-if='scope && reports.unread.value.error'
                class='mb-2'
                severity='warning'
                :title='`${reports.unread.value.error} of ${reports.unread.value.total} Data Syncs could not be read`'
                description='Their reports are not counted. They are read again shortly.'
            />
            <div
                v-if='structures.length'
                class='card mb-2'
            >
                <div class='card-header py-2'>
                    <div class='card-title'>
                        Structures ({{ structures.length }})
                    </div>
                </div>
                <div class='card-body py-2'>
                    <div class='d-flex flex-wrap gap-2 mb-2'>
                        <span
                            v-for='level in DAMAGE_ORDER'
                            :key='level'
                            class='badge text-white'
                            :style='`background-color: ${damageOf(level).colour}`'
                            :title='`${damageOf(level).label}: ${damage[level] ?? 0} structures`'
                        >
                            {{ damageOf(level).label }} {{ damage[level] ?? 0 }}
                        </span>
                    </div>
                    <div class='small text-secondary'>
                        In these structures, victims: {{ totals.confirmedVictims }} confirmed, {{ totals.potentialVictims }} potential.
                        Casualties: {{ totals.confirmedCasualties }} confirmed, {{ totals.potentialCasualties }} potential.
                    </div>
                </div>
            </div>

            <input
                v-model='search'
                class='form-control mb-2'
                type='search'
                placeholder='Search callsign, notes or hazards'
                aria-label='Search WASP reports'
            >
            <div class='d-flex align-items-center gap-2 mb-2'>
                <label
                    for='wasp-sort'
                    class='small text-secondary flex-shrink-0'
                >Sort by</label>
                <select
                    id='wasp-sort'
                    v-model='sort'
                    class='form-select'
                >
                    <option
                        v-for='o in SORTS'
                        :key='o.key'
                        :value='o.key'
                    >
                        {{ o.label }}
                    </option>
                </select>
            </div>
            <div
                v-if='sort === "distance" && origin'
                class='small text-secondary mb-2'
            >
                Distance from {{ origin.from }}.
            </div>
            <div
                class='d-flex flex-wrap gap-2 mb-2'
                role='group'
                aria-label='Filters'
            >
                <button
                    v-for='f in FILTERS'
                    :key='f.key'
                    type='button'
                    class='btn'
                    :class='selected.has(f.key) ? "btn-primary" : "btn-outline-secondary"'
                    :aria-pressed='selected.has(f.key)'
                    :title='filterHint(f.key, filterCounts[f.key])'
                    @click='toggle(f.key)'
                >
                    {{ f.label }} <span class='opacity-75 ms-1'>{{ filterCounts[f.key] }}</span>
                </button>
                <button
                    v-if='selected.size'
                    type='button'
                    class='btn btn-link'
                    @click='selected = new Set()'
                >
                    Clear
                </button>
            </div>

            <!-- Between the filters and the list it applies to: it exports what the list shows -->
            <WaspExport
                v-if='exporting'
                :api='api'
                :rows='shown'
                :total='rows.length'
                :narrowed='!!search.trim() || selected.size > 0'
            />
            <div
                v-if='!rows.length && scope'
                class='text-center text-secondary py-4'
            >
                No WASP reports in {{ scope.missions.length === 1 ? 'this Data Sync' : 'these Data Syncs' }}.
            </div>
            <div
                v-else-if='!rows.length'
                class='text-center text-secondary py-4'
            >
                <div>No WASP reports on the map.</div>
                <div class='small'>
                    They appear when a team sends a WASP marker, live or through a Data Sync the server shares with you.
                </div>
            </div>
            <div
                v-else-if='!shown.length'
                class='text-center text-secondary py-4'
            >
                Nothing matches the filter.
            </div>

            <template v-if='scope && mode === "by"'>
                <div
                    v-for='group in reports.groups.value'
                    :key='group.guid'
                    class='card mb-2'
                >
                    <div class='card-header py-2 d-flex align-items-center gap-2'>
                        <DataSyncBadge
                            :guid='group.guid'
                            :name='group.name'
                        />
                        <span
                            class='ms-auto small text-secondary'
                            v-text='group.state === "ok" ? `${group.rows.length} reports` : group.state === "loading" ? "Reading..." : ""'
                        />
                    </div>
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
                        v-else-if='group.state === "ok"'
                        class='card-body py-2 pb-0'
                    >
                        <div
                            v-if='!filterRows(group.rows).length'
                            class='small text-secondary pb-2'
                        >
                            {{ group.rows.length ? 'Nothing matches the filter.' : 'No WASP reports in this Data Sync.' }}
                        </div>
                        <WaspReportCard
                            v-for='row in filterRows(group.rows)'
                            :key='row.id'
                            :row='row'
                            :now='now'
                            :meta='metaOf(row)'
                            @open='open'
                        />
                    </div>
                </div>
            </template>
            <template v-else>
                <WaspReportCard
                    v-for='row in shown'
                    :key='row.id'
                    :row='row'
                    :now='now'
                    :meta='metaOf(row)'
                    :data-sync='scope && scope.missions.length > 1 ? dataSyncOf(row.mission) : undefined'
                    @open='open'
                />
            </template>

            <TablerInlineAlert
                v-if='unsupported.length'
                class='mt-2'
                severity='warning'
                title='Some markers are not listed'
                :description='`${unsupported.length} marker${unsupported.length === 1 ? "" : "s"} use a WASP version this plugin does not read (${[...new Set(unsupported.map((u) => u.version))].join(", ")}).`'
            />
        </template>
    </MenuTemplate>
</template>

<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { TablerLoading, TablerAlert, TablerIconButton, TablerInlineAlert } from '@tak-ps/vue-tabler';
import { IconDownload, IconSettings } from '@tabler/icons-vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import MenuTemplate from './MenuTemplate.vue';
import WaspExport from './WaspExport.vue';
import WaspReportCard from './WaspReportCard.vue';
import WaspSourcePicker from './WaspSourcePicker.vue';
import DataSyncBadge from './DataSyncBadge.vue';
import { DAMAGE_ORDER, ago, damageOf } from './labels.ts';
import { useNow } from './now.ts';
import { FILTERS, filterHint, matches, passes, whoAmI } from './filters.ts';
import type { FilterKey } from './filters.ts';
import { myCallsign, useWaspRows } from './state.ts';
import { appReader } from './reader.ts';
import { apiReports } from './shared.ts';
import { server } from './server.ts';
import { listEvents } from './events.ts';
import { ALL, resolveSource, sanitizeSource } from './source.ts';
import type { EventChoice, Source } from './source.ts';
import { useEventReports } from './useEventReports.ts';
import type { EventMission } from './event-reports.ts';
import type { WaspRow } from './state.ts';
import { creatorOf, features, missionsOf as hostMissions, tabsOf } from './host.ts';
import { SORTS, distanceMetres, formatDistance, sortRows } from './sort.ts';
import type { SortKey } from './sort.ts';
import { saveSetting, useSetting } from './settings.ts';
import { DETAIL_ROUTE, SETTINGS_ROUTE } from './constants.ts';

const props = defineProps<{ api: PluginAPI }>();
const router = useRouter();
const everything = useWaspRows(props.api);
/** Which reports the list shows, kept on this device: everything the device holds, or the Data Syncs of an Event or picked ones */
const SOURCE_KEY = 'list-source';
const MODE_KEY = 'list-mode';
const storedSource = useSetting<unknown>(SOURCE_KEY, ALL);
const source = computed<Source>({
    get: () => sanitizeSource(storedSource.value),
    set: (value) => saveSetting(SOURCE_KEY, value),
});
const mode = useSetting<'merged' | 'by'>(MODE_KEY, 'merged');
const events = ref<EventChoice[]>([]);
const eventsReady = ref(false);
const subscribedList = ref<EventMission[]>([]);
const subscription = hostMissions(props.api)?.subscribed().subscribe({
    next: (list) => { subscribedList.value = list.map((m) => ({ guid: m.guid, name: m.name })); },
});
onBeforeUnmount(() => subscription?.unsubscribe());
onMounted(async () => {
    try {
        events.value = await listEvents(server);
    } catch {
        // A server without Events leaves the choice of Events out
    }
    eventsReady.value = true;
});
const resolved = computed(() => resolveSource(source.value, events.value, subscribedList.value));
const scope = computed(() => resolved.value.scope);
const sourceLabel = computed(() => {
    if (scope.value) return scope.value.label;
    if (source.value.kind === 'event' && !eventsReady.value) return 'Reading the Events';
    return 'Everything on the map';
});
const reports = useEventReports(appReader(props.api, apiReports), computed(() => scope.value?.missions ?? []));
/** An Event that has not been looked up yet is waited for, not mistaken for one that is gone */
const waitingForEvent = computed(() => source.value.kind === 'event' && !eventsReady.value);
const rows = computed<WaspRow[]>(() => scope.value ? reports.merged.value.map((m) => m.row) : everything.rows.value);
const unsupported = computed(() => scope.value ? [] : everything.unsupported.value);
const loading = computed(() => waitingForEvent.value || (scope.value ? reports.loading.value : everything.loading.value));
const error = computed(() => scope.value ? undefined : everything.error.value);
const dataSyncOf = (guid: string | undefined) => {
    const m = scope.value?.missions.find((x) => x.guid === guid);
    return m ? { guid: m.guid, name: m.name } : undefined;
};

const search = ref('');

/** The export panel is open */
const exporting = ref(false);
const now = useNow();
const selected = ref<Set<FilterKey>>(new Set());
const callsign = ref<string | undefined>();
const me = computed(() => whoAmI(callsign.value, rows.value.map((r) => r.wasp)));

onMounted(async () => {
    callsign.value = await myCallsign(props.api);
});

/** How the list is put in order, kept on this device */
const sort = useSetting<SortKey>('list-sort', 'time');
/**
 * The place the distance is from: the user's own marker when the app has it, otherwise the middle of the map. It is looked up
 * when the sort is chosen, which is when the user cares
 */
const origin = ref<{ position: [number, number]; from: string } | undefined>();
async function findOrigin() {
    if (sort.value !== 'distance') return;
    try {
        const mine = (await creatorOf(props.api)).uid;
        const self = mine ? (await features(props.api).list({ filter: (f) => String(f.id) === mine })).at(0) : undefined;
        const geometry = self?.geometry as { type?: string; coordinates?: number[] } | undefined;
        if (geometry?.type === 'Point' && typeof geometry.coordinates?.[0] === 'number' && typeof geometry.coordinates?.[1] === 'number') {
            origin.value = { position: [geometry.coordinates[0], geometry.coordinates[1]], from: 'you' };
            return;
        }
    } catch {
        // Fall back to the map
    }
    try {
        const center = props.api.map.getCenter();
        origin.value = { position: [center.lng, center.lat], from: 'the middle of the map' };
    } catch {
        origin.value = undefined;
    }
}
watch(sort, findOrigin, { immediate: true });
const distanceTo = (row: WaspRow): string => (origin.value && row.coordinates ? formatDistance(distanceMetres(origin.value.position, row.coordinates)) : '');
/** The reports that pass the search and the filters, in the order that is chosen */
function filterRows(list: WaspRow[]): WaspRow[] {
    const q = search.value.trim().toLowerCase();
    return sortRows(list, sort.value, origin.value?.position).filter((row) => {
        if (!passes(selected.value, row.wasp, me.value)) return false;
        if (!q) return true;
        return [row.callsign, row.wasp.notes, row.wasp.hazards].some((t) => t?.toLowerCase().includes(q));
    });
}
const shown = computed(() => filterRows(rows.value));
/** What the right of the first line of a card says instead of how long ago the report changed */
const metaOf = (row: WaspRow): string | undefined => sort.value === 'distance' && distanceTo(row) ? `${distanceTo(row)}, ${ago(row.wasp.updated, now.value)}` : undefined;

/** How many objects each filter accepts on its own, so a filter that would list nothing is visible as such */
const filterCounts = computed(() => {
    const counts = {} as Record<FilterKey, number>;
    for (const f of FILTERS) counts[f.key] = rows.value.filter((r) => matches(f.key, r.wasp, me.value)).length;
    return counts;
});

function toggle(key: FilterKey) {
    const next = new Set(selected.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selected.value = next;
}

const structures = computed(() => rows.value.filter((r) => r.wasp.kind === 'structure'));

const damage = computed(() => {
    const out: Record<string, number> = {};
    for (const r of structures.value) {
        const level = r.wasp.fields.damageLevel ?? 'NONE';
        out[level] = (out[level] ?? 0) + 1;
    }
    return out;
});

const totals = computed(() => {
    const sum = { confirmedVictims: 0, potentialVictims: 0, confirmedCasualties: 0, potentialCasualties: 0 };
    for (const r of structures.value) {
        for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += r.wasp.counts?.[key] ?? 0;
    }
    return sum;
});

/** The marker's own page, which opens on the WASP tab. A host without marker tabs gets the plugin's own page instead */
function open(id: string) {
    if (tabsOf(props.api)) router.push(`/cot/${encodeURIComponent(id)}`);
    else router.push({ name: DETAIL_ROUTE, params: { uid: id } });
}
</script>

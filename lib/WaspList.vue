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
                v-if='!rows.length'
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

            <button
                v-for='row in shown'
                :key='row.id'
                type='button'
                class='card mb-2 text-start w-100'
                @click='open(row.id)'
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
                        <span
                            class='ms-auto text-secondary small'
                            v-text='sort === "distance" && distanceTo(row) ? `${distanceTo(row)}, ${ago(row.wasp.updated)}` : ago(row.wasp.updated)'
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
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { TablerLoading, TablerAlert, TablerIconButton, TablerInlineAlert } from '@tak-ps/vue-tabler';
import { IconDownload, IconSettings } from '@tabler/icons-vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import MenuTemplate from './MenuTemplate.vue';
import WaspExport from './WaspExport.vue';
import { DAMAGE_ORDER, ago, damageOf, typeLabel } from './labels.ts';
import { searchStatus } from './search.ts';
import { useNow } from './now.ts';
import { FILTERS, matches, passes, whoAmI } from './filters.ts';
import type { FilterKey } from './filters.ts';
import type { WaspObject } from './schema.ts';
import { myCallsign, useWaspRows } from './state.ts';
import type { WaspRow } from './state.ts';
import { creatorOf, features, tabsOf } from './host.ts';
import { SORTS, distanceMetres, formatDistance, sortRows } from './sort.ts';
import type { SortKey } from './sort.ts';
import { useSetting } from './settings.ts';
import { DETAIL_ROUTE, SETTINGS_ROUTE } from './constants.ts';

const props = defineProps<{ api: PluginAPI }>();
const router = useRouter();
const { rows, unsupported, loading, error } = useWaspRows(props.api);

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
const shown = computed(() => {
    const q = search.value.trim().toLowerCase();
    return sortRows(rows.value, sort.value, origin.value?.position).filter((row) => {
        if (!passes(selected.value, row.wasp, me.value)) return false;
        if (!q) return true;
        return [row.callsign, row.wasp.notes, row.wasp.hazards].some((t) => t?.toLowerCase().includes(q));
    });
});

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

/** The damage badge already says it is a structure, so a structure is named only when it is a multi residence */
function kindText(wasp: WaspObject): string {
    if (wasp.kind === 'structure' && wasp.fields.damageLevel) return wasp.fields.type === 'RESIDENTIAL_MULTI' ? typeLabel(wasp) : '';
    return typeLabel(wasp);
}

/** The marker's own page, which opens on the WASP tab. A host without marker tabs gets the plugin's own page instead */
function open(id: string) {
    if (tabsOf(props.api)) router.push(`/cot/${encodeURIComponent(id)}`);
    else router.push({ name: DETAIL_ROUTE, params: { uid: id } });
}
</script>

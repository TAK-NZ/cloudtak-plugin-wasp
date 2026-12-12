<template>
    <MenuTemplate
        name='New WASP Marker'
        class='wasp-report'
    >
        <TablerInlineAlert
            v-if='!supported'
            severity='warning'
            title='Cannot place markers'
            description='This CloudTAK cannot place WASP markers. It needs the TAK-NZ fork&apos;s drawing, Data Sync and icon support.'
        />

        <template v-else>
            <TablerInlineAlert
                v-if='at'
                severity='info'
                title='Placing at a chosen place'
                :description='`The marker goes to ${at[1].toFixed(5)}, ${at[0].toFixed(5)}, the place you chose on the map.`'
            />
            <!-- A WASP marker is always filed in a Data Sync, never broadcast -->
            <div class='card card-body py-2 mb-2'>
                <TablerEnum
                    v-if='writable.length'
                    v-model='syncLabel'
                    label='Filed in Data Sync'
                    description='Every marker you place goes into this Data Sync, and is not broadcast.'
                    :options='syncLabels'
                />
                <TablerInlineAlert
                    v-else
                    severity='warning'
                    title='No Data Sync'
                    description='You are not subscribed to a Data Sync you can add to. Subscribe to the incident&apos;s Data Sync first, then come back.'
                />
                <TablerToggle
                    class='mt-2'
                    :model-value='askDetails'
                    label='Ask for details before placing'
                    @update:model-value='saveSetting("ask-details", $event)'
                />
            </div>
            <!-- ATAK's quick edit: what can be said about the marker as it is placed -->
            <WaspPlacementDetails
                v-if='pending'
                :api='api'
                :item='pending'
                @submit='place(pending, $event)'
                @cancel='pending = undefined'
            />
            <TablerInput
                v-if='!pending'
                v-model='search'
                class='mb-2'
                icon='search'
                placeholder='Search markers'
            />

            <template v-if='!pending'>
                <!-- The kinds the user placed last -->
                <template v-if='!query && favouriteItems.length'>
                    <div class='fw-bold mb-1'>
                        Recent
                    </div>
                    <div class='wasp-tiles mb-3'>
                        <button
                            v-for='item in favouriteItems'
                            :key='itemKey(item)'
                            type='button'
                            class='wasp-tile'
                            :disabled='!sync'
                            @click='choose(item)'
                        >
                            <WaspIcon
                                :api='api'
                                :name='itemIconName(item)'
                            />
                            <span
                                class='wasp-tile-name'
                                v-text='item.name'
                            />
                        </button>
                    </div>
                </template>

                <div class='d-flex align-items-center mb-1'>
                    <div class='fw-bold'>
                        Icon Sets
                    </div>
                    <button
                        type='button'
                        class='btn btn-link ms-auto'
                        :aria-expanded='managing'
                        @click='managing = !managing'
                    >
                        {{ managing ? 'Done' : 'Manage' }}
                    </button>
                </div>

                <!-- Which sets are offered at all, as ATAK's Manage Icon Sets -->
                <div
                    v-if='managing'
                    class='card card-body py-2 mb-2'
                >
                    <TablerToggle
                        v-for='set in PALETTE'
                        :key='set.title'
                        :model-value='!off.includes(set.title)'
                        :label='set.title'
                        @update:model-value='toggleSet(set.title)'
                    />
                </div>
                <div
                    v-if='!visibleSets.length'
                    class='text-center text-secondary py-3'
                >
                    {{ query ? 'No marker matches.' : 'All icon sets are switched off. Use Manage to switch one on.' }}
                </div>

                <div
                    v-for='set in visibleSets'
                    :key='set.title'
                    class='card mb-2'
                >
                    <button
                        type='button'
                        class='wasp-fold px-3'
                        :aria-expanded='isOpen(set.title)'
                        @click='toggleOpen(set.title)'
                    >
                        <component
                            :is='isOpen(set.title) ? IconChevronDown : IconChevronRight'
                            :size='20'
                            stroke='1.5'
                            class='me-2 flex-shrink-0'
                        />
                        <span class='fw-bold flex-grow-1'>{{ set.title }}</span>
                        <span class='text-secondary small'>{{ count(set) }}</span>
                    </button>
                    <div
                        v-if='isOpen(set.title)'
                        class='px-3 pb-2'
                    >
                        <div
                            v-for='group in set.groups'
                            :key='group.title'
                            class='mb-2'
                        >
                            <button
                                type='button'
                                class='wasp-fold'
                                :aria-expanded='isOpen(`${set.title}/${group.title}`)'
                                @click='toggleOpen(`${set.title}/${group.title}`)'
                            >
                                <component
                                    :is='isOpen(`${set.title}/${group.title}`) ? IconChevronDown : IconChevronRight'
                                    :size='18'
                                    stroke='1.5'
                                    class='me-1 flex-shrink-0'
                                />
                                <span class='subheader flex-grow-1'>{{ group.title }}</span>
                            </button>
                            <div
                                v-if='isOpen(`${set.title}/${group.title}`)'
                                class='wasp-tiles'
                            >
                                <button
                                    v-for='item in group.items'
                                    :key='itemKey(item) + item.name'
                                    type='button'
                                    class='wasp-tile'
                                    :disabled='!sync'
                                    @click='choose(item)'
                                >
                                    <WaspIcon
                                        :api='api'
                                        :name='itemIconName(item)'
                                    />
                                    <span
                                        class='wasp-tile-name'
                                        v-text='item.name'
                                    />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <TablerInlineAlert
                    v-if='error'
                    severity='danger'
                    title='Could not place'
                    :description='error'
                />
            </template>
        </template>
    </MenuTemplate>
</template>

<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { TablerEnum, TablerInput, TablerInlineAlert, TablerToggle } from '@tak-ps/vue-tabler';
import type { PluginAPI } from '@tak-ps/cloudtak';
import MenuTemplate from './MenuTemplate.vue';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-vue';
import WaspIcon from './WaspIcon.vue';
import WaspPlacementDetails from './WaspPlacementDetails.vue';
import { PALETTE } from './palette-data.ts';
import { findItem, itemIconName, itemKey } from './palette.ts';
import type { PaletteItem, PaletteSet } from './palette.ts';
import { newObject } from './create.ts';
import type { PlacementDetails } from './create.ts';
import { canCreate, drawOf, missionsOf } from './host.ts';
import type { HostMission } from './host.ts';
import { saveSetting, useSetting } from './settings.ts';
import { everyWaspObject } from './state.ts';
import { WaspPlacementPreview } from './map-preview.ts';

const props = defineProps<{ api: PluginAPI }>();
const router = useRouter();
const route = useRoute();
/** A place the user chose on the map, from its radial menu: `?at=<lng>,<lat>`. Without it the marker is placed where they tap */
const at = computed<[number, number] | undefined>(() => {
    const [lng, lat] = String(route.query.at ?? '').split(',').map(Number);
    return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 && route.query.at ? [lng, lat] : undefined;
});
const supported = canCreate(props.api);

/** What this device remembers: the Data Sync, the markers placed last and the sets switched off */
const syncSetting = useSetting<string>('datasync', '');
const favourites = useSetting<string[]>('favourites', []);
const off = useSetting<string[]>('sets-off', []);

const missions = ref<HostMission[]>([]);
let subscription: { unsubscribe(): void } | undefined;
onMounted(() => {
    subscription = missionsOf(props.api)?.subscribed().subscribe({ next: (list) => { missions.value = list; } });
});
onBeforeUnmount(() => subscription?.unsubscribe());

/** Only a Data Sync the user can add to is offered */
const writable = computed(() => missions.value.filter((m) => m.writable));
/** The names, told apart by a piece of the GUID when two Data Syncs are called the same */
const syncLabels = computed(() => {
    const counts = new Map<string, number>();
    for (const m of writable.value) counts.set(m.name, (counts.get(m.name) ?? 0) + 1);
    return writable.value.map((m) => ((counts.get(m.name) ?? 0) > 1 ? `${m.name} (${m.guid.slice(0, 4)})` : m.name));
});

/** The Data Sync to file in: the one chosen on this device, else the active one, else the only one there is */
const sync = computed<string | undefined>(() => {
    const ok = (guid: string | undefined) => (guid && writable.value.some((m) => m.guid === guid) ? guid : undefined);
    return ok(syncSetting.value)
        ?? ok(missionsOf(props.api)?.active())
        ?? (writable.value.length === 1 ? writable.value[0].guid : undefined);
});
const syncLabel = computed({
    get: () => {
        const at = writable.value.findIndex((m) => m.guid === sync.value);
        return at >= 0 ? syncLabels.value[at] : '';
    },
    set: (label: string) => {
        const at = syncLabels.value.indexOf(label);
        if (at >= 0) saveSetting('datasync', writable.value[at].guid);
    },
});

const search = ref<string | number | undefined>('');
const query = computed(() => String(search.value ?? '').trim().toLowerCase());
const managing = ref(false);
const error = ref('');

/** The sets that are switched on, and with a search only the markers that match, in the groups they are in */
const visibleSets = computed<PaletteSet[]>(() => {
    const sets = PALETTE.filter((set) => !off.value.includes(set.title));
    if (!query.value) return sets;
    return sets
        .map((set) => ({
            title: set.title,
            groups: set.groups
                .map((group) => ({ title: group.title, items: group.items.filter((i) => i.name.toLowerCase().includes(query.value) || group.title.toLowerCase().includes(query.value)) }))
                .filter((group) => group.items.length),
        }))
        .filter((set) => set.groups.length);
});

/** Open sets and groups. The first set starts open, and a search opens everything it found */
const opened = ref<Set<string>>(new Set([PALETTE.find((s) => !off.value.includes(s.title))?.title ?? '']));
const closed = ref<Set<string>>(new Set());
function isOpen(key: string): boolean {
    if (query.value) return true;
    return key.includes('/') ? !closed.value.has(key) : opened.value.has(key);
}
function toggleOpen(key: string) {
    const target = key.includes('/') ? closed : opened;
    const next = new Set(target.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    target.value = next;
}
const count = (set: PaletteSet) => set.groups.reduce((n, g) => n + g.items.length, 0);

function toggleSet(title: string) {
    saveSetting('sets-off', off.value.includes(title) ? off.value.filter((t) => t !== title) : [...off.value, title]);
}

const favouriteItems = computed(() => favourites.value.map((key) => findItem(PALETTE, key)).filter((i): i is PaletteItem => !!i));
function remember(item: PaletteItem) {
    const key = itemKey(item);
    saveSetting('favourites', [key, ...favourites.value.filter((k) => k !== key)].slice(0, 8));
}

/** Whether a marker asks for details first, as ATAK's quick edit does, which the user can switch off to place faster */
const askDetails = useSetting<boolean>('ask-details', true);
/** The marker that was chosen and is waiting for its details */
const pending = ref<PaletteItem | undefined>();
/**
 * A temporary mark on the map where the user tapped, until the marker is placed or the menu is left: a ring at first, and a
 * faded copy of the icon once a kind is chosen. Only for a place chosen from the map's menu, as a marker placed by a tap is
 * shown by the app's own tool
 */
const preview = new WaspPlacementPreview(props.api);
watch([at, pending], () => {
    if (at.value) preview.show(at.value, pending.value ? itemIconName(pending.value) : undefined);
    else preview.clear();
}, { immediate: true });
onBeforeUnmount(() => preview.clear());
function choose(item: PaletteItem) {
    if (askDetails.value) pending.value = item;
    else void place(item);
}
/** Close the menu so the map shows, and complete the marker where the user taps, with what was said about it */
async function place(item: PaletteItem, details?: PlacementDetails) {
    const mission = sync.value;
    if (!mission) return;
    error.value = '';
    try {
        remember(item);
        await drawOf(props.api)?.placePoint({
            icon: itemIconName(item),
            at: at.value,
            build: async (placed) => {
                const properties = newObject(item, {
                    uid: String(placed.properties.id),
                    position: placed.position,
                    creator: { uid: placed.creator.uid, callsign: placed.creator.callsign },
                    existing: await everyWaspObject(props.api),
                    details,
                });
                return { properties, mission };
            },
        });
        // On a phone the menu covers the map, where the marker is to be placed. A marker at a chosen place is placed already,
        // and its own page has opened
        pending.value = undefined;
        if (!at.value) await router.push('/');
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}
</script>

<style scoped>
.wasp-tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
    gap: 8px;
}
.wasp-tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-height: 88px;
    padding: 8px 4px;
    color: inherit;
    font: inherit;
    background: transparent;
    border: 1px solid var(--tblr-border-color, #3c4a5f);
    border-radius: 8px;
}
.wasp-tile:disabled {
    opacity: 0.5;
}
.wasp-tile-name {
    font-size: 0.8rem;
    line-height: 1.15;
    text-align: center;
    overflow-wrap: anywhere;
}
</style>

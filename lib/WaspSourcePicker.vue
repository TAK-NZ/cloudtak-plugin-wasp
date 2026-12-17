<template>
    <div class='wasp-source'>
        <label
            class='form-label mb-1'
            for='wasp-source'
        >Source</label>
        <button
            id='wasp-source'
            type='button'
            class='form-select text-start'
            :aria-expanded='open'
            @click='open = !open'
        >
            <span v-text='label' />
        </button>
        <div
            v-if='open'
            class='card mt-1'
        >
            <div class='list-group list-group-flush small'>
                <button
                    type='button'
                    class='list-group-item list-group-item-action d-flex align-items-center'
                    @click='pick({ kind: "all" })'
                >
                    <IconCheck
                        v-if='source.kind === "all"'
                        :size='16'
                        class='me-2 text-primary flex-shrink-0'
                    />
                    <span :class='{ "ms-4": source.kind !== "all" }'>Everything on the map</span>
                </button>
                <template v-if='events.length'>
                    <div class='list-group-item text-secondary text-uppercase fw-bold py-1 wasp-source-heading'>
                        Events
                    </div>
                    <button
                        v-for='event in events'
                        :key='event.id'
                        type='button'
                        class='list-group-item list-group-item-action d-flex align-items-center'
                        @click='pick({ kind: "event", id: event.id })'
                    >
                        <IconCheck
                            v-if='source.kind === "event" && source.id === event.id'
                            :size='16'
                            class='me-2 text-primary flex-shrink-0'
                        />
                        <span :class='{ "ms-4": !(source.kind === "event" && source.id === event.id) }'>
                            {{ event.name }}
                            <span class='text-secondary'>({{ event.missions.length === 1 ? '1 Data Sync' : `${event.missions.length} Data Syncs` }})</span>
                        </span>
                    </button>
                </template>
                <template v-if='subscribed.length'>
                    <div class='list-group-item text-secondary text-uppercase fw-bold py-1 wasp-source-heading'>
                        Data Syncs, pick one or more
                    </div>
                    <label
                        v-for='m in subscribed'
                        :key='m.guid'
                        class='list-group-item d-flex align-items-center gap-2'
                    >
                        <input
                            class='form-check-input m-0'
                            type='checkbox'
                            :checked='picked.has(m.guid)'
                            @change='toggle(m.guid)'
                        >
                        <DataSyncBadge
                            :guid='m.guid'
                            :name='m.name'
                        />
                    </label>
                </template>
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import { IconCheck } from '@tabler/icons-vue';
import DataSyncBadge from './DataSyncBadge.vue';
import type { EventMission } from './event-reports.ts';
import type { EventChoice, Source } from './source.ts';
/**
 * The choice of which reports the list shows: everything, the Data Syncs of one Event, or Data Syncs picked one by one. Only the
 * Data Syncs the user is subscribed to can be picked one by one, as only those have reports on this device
 */
const props = defineProps<{
    source: Source;
    label: string;
    events: EventChoice[];
    subscribed: EventMission[];
}>();
const emit = defineEmits<{ 'update:source': [source: Source] }>();
const open = ref(false);
const picked = computed(() => new Set(props.source.kind === 'syncs' ? props.source.guids : []));
function pick(source: Source) {
    emit('update:source', source);
    open.value = false;
}
function toggle(guid: string) {
    const next = new Set(picked.value);
    if (next.has(guid)) next.delete(guid);
    else next.add(guid);
    emit('update:source', next.size ? { kind: 'syncs', guids: [...next] } : { kind: 'all' });
}
</script>
<style>
.wasp-source-heading {
    font-size: 0.7rem;
}
</style>

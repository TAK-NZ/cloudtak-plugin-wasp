<template>
    <!-- ATAK's Bulk Add: how many victims and fatalities of each kind, with no details -->
    <div class='border rounded p-2 mt-2 wasp-report'>
        <div class='fw-bold mb-2'>
            Bulk Add
        </div>
        <WaspVictimCounts v-model='counts' />
        <div class='small text-secondary my-2'>
            Up to {{ MAX_BULK }} in all. Confirmed victims and fatalities are added as records you can fill in later. Potential victims are
            added to the count.
        </div>
        <div class='btn-list'>
            <button
                type='button'
                class='btn btn-primary'
                :disabled='busy || total === 0'
                @click='emit("submit", { ...counts })'
            >
                {{ busy ? 'Adding' : 'Add' }}
            </button>
            <button
                type='button'
                class='btn'
                :disabled='busy'
                @click='emit("cancel")'
            >
                Cancel
            </button>
        </div>
        <TablerInlineAlert
            v-if='error'
            severity='danger'
            title='Could not add'
            :description='error'
        />
    </div>
</template>
<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed, ref } from 'vue';
import WaspVictimCounts from './WaspVictimCounts.vue';
import type { BulkCounts } from './WaspVictimCounts.vue';
import { MAX_BULK } from './victims.ts';
defineProps<{ busy?: boolean; error?: string }>();
const emit = defineEmits<{ submit: [counts: BulkCounts]; cancel: [] }>();
const counts = ref<BulkCounts>({ potential: 0, confirmed: 0, fatalPotential: 0, fatalConfirmed: 0 });
const total = computed(() => counts.value.potential + counts.value.confirmed + counts.value.fatalPotential + counts.value.fatalConfirmed);
</script>

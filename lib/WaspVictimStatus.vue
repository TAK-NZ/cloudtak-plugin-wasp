<template>
    <!-- ATAK's Victim Status dialog, as a panel under the victim -->
    <div class='border rounded p-2 mt-2 wasp-report'>
        <div class='fw-bold mb-1'>
            Victim Status
        </div>
        <label class='form-check mb-1'>
            <input
                v-model='action'
                class='form-check-input'
                type='radio'
                value='rescue'
            >
            <span class='form-check-label'>Rescue</span>
        </label>
        <div
            v-if='action === "rescue"'
            class='ms-4 mb-1'
        >
            <label
                v-for='option in options'
                :key='option.value'
                class='form-check mb-1'
            >
                <input
                    v-model='how'
                    class='form-check-input'
                    type='radio'
                    :value='option.value'
                >
                <span class='form-check-label'>{{ option.label }}</span>
            </label>
            <input
                v-if='how !== "SHELTER"'
                v-model='location'
                class='form-control mt-1'
                type='text'
                placeholder='New location'
                aria-label='New location'
                maxlength='200'
            >
        </div>
        <label class='form-check mb-2'>
            <input
                v-model='action'
                class='form-check-input'
                type='radio'
                value='fatality'
            >
            <span class='form-check-label'>Fatality</span>
        </label>
        <div class='btn-list'>
            <button
                type='button'
                class='btn btn-primary'
                :disabled='busy'
                @click='submit'
            >
                {{ busy ? "Updating" : "Update" }}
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
            title='Could not update'
            :description='error'
        />
    </div>
</template>

<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed, ref } from 'vue';
import type { VictimStatusChange } from './edit.ts';
import type { WaspVictim } from './schema.ts';

const props = defineProps<{
    victim: WaspVictim;
    /** In a structure, vehicle or shelter. Only then can the victim shelter in place */
    inside: boolean;
    busy: boolean;
    error?: string;
}>();

const emit = defineEmits<{
    submit: [change: VictimStatusChange];
    cancel: [];
}>();

// Start from what the victim is now, as ATAK's dialog does
const fatal = props.victim.state === 'FATAL_CONFIRMED';
const action = ref<'rescue' | 'fatality'>(fatal ? 'fatality' : 'rescue');
const rescued = props.victim.state === 'RESCUED' ? props.victim.rescue : undefined;
const how = ref<'SHELTER' | 'EVAC' | 'MED_EVAC'>(rescued === 'SHELTER' || rescued === 'EVAC' || rescued === 'MED_EVAC' ? rescued : props.inside ? 'SHELTER' : 'EVAC');
const location = ref(props.victim.rescueLocation ?? '');

const options = computed(() => [
    ...(props.inside ? [{ value: 'SHELTER' as const, label: 'Shelter in place' }] : []),
    { value: 'EVAC' as const, label: 'Evacuated' },
    { value: 'MED_EVAC' as const, label: 'Med-evacuated' },
]);

function submit() {
    emit('submit', action.value === 'fatality' ? { kind: 'fatality' } : { kind: 'rescue', how: how.value, location: location.value });
}
</script>

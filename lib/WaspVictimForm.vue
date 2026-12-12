<template>
    <!-- ATAK's Victim Information dialog: the state, then movement, age, sex and triage, and notes -->
    <div class='border rounded p-2 mt-2 wasp-report'>
        <div class='fw-bold mb-2'>
            {{ title }}
        </div>
        <div class='small text-secondary mb-1'>
            State
        </div>
        <WaspToggle
            v-model='state'
            label='State'
            :options='stateOptions'
            class='mb-2'
        />
        <div class='small text-secondary mb-1'>
            Movement
        </div>
        <WaspToggle
            v-model='movement'
            label='Movement'
            :options='MOVEMENT'
            class='mb-2'
        />
        <div class='small text-secondary mb-1'>
            Age
        </div>
        <WaspToggle
            v-model='age'
            label='Age'
            :options='AGE'
            class='mb-2'
        />
        <div class='small text-secondary mb-1'>
            Sex
        </div>
        <WaspToggle
            v-model='sex'
            label='Sex'
            :options='SEX'
            class='mb-2'
        />
        <div class='small text-secondary mb-1'>
            Triage
        </div>
        <WaspToggle
            v-model='triage'
            label='Triage'
            :options='TRIAGE'
            class='mb-2'
        />
        <div class='small text-secondary mb-1'>
            Notes
        </div>
        <textarea
            v-model='notes'
            class='form-control mb-2'
            rows='3'
            maxlength='4000'
            aria-label='Notes'
        />
        <div class='btn-list'>
            <button
                type='button'
                class='btn btn-primary'
                :disabled='busy'
                @click='submit'
            >
                {{ busy ? 'Saving' : submitLabel }}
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
            title='Could not save'
            :description='error'
        />
    </div>
</template>
<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed, ref } from 'vue';
import WaspToggle from './WaspToggle.vue';
import type { ToggleOption } from './WaspToggle.vue';
import { AGE, MOVEMENT, SEX, TRIAGE } from './kinds.ts';
import { BLANK_VICTIM } from './edit.ts';
import type { VictimValues } from './edit.ts';
const props = withDefaults(defineProps<{
    title: string;
    submitLabel: string;
    /** What is known of the victim, or nothing for a new one */
    initial?: VictimValues;
    busy?: boolean;
    error?: string;
}>(), { initial: () => ({ ...BLANK_VICTIM }), busy: false, error: '' });
const emit = defineEmits<{ submit: [values: VictimValues]; cancel: [] }>();
const state = ref<string>(props.initial.state);
const movement = ref<string>(props.initial.movement);
const age = ref<string>(props.initial.age);
const sex = ref<string>(props.initial.sex);
const triage = ref<string>(props.initial.triage);
const notes = ref(props.initial.notes);
const STATES: Record<string, string> = {
    POTENTIAL: 'Potential',
    CONFIRMED: 'Confirmed',
    FATAL_POTENTIAL: 'Potential fatality',
    FATAL_CONFIRMED: 'Confirmed fatality',
    RESCUED: 'Rescued',
    FATAL_REMOVED: 'Fatality removed',
};
/**
 * The states to choose from. A victim that has been found is confirmed or a fatality. Potential is only there for a victim that
 * already is, and so are the states that Update Status sets, because they need to be told where to
 */
const stateOptions = computed<ToggleOption[]>(() => {
    const keep = ['CONFIRMED', 'FATAL_POTENTIAL', 'FATAL_CONFIRMED'];
    if (['POTENTIAL', 'RESCUED', 'FATAL_REMOVED'].includes(props.initial.state)) keep.unshift(props.initial.state);
    return keep.map((value) => ({ value, label: STATES[value] }));
});
function submit() {
    emit('submit', {
        state: state.value as VictimValues['state'],
        movement: movement.value as VictimValues['movement'],
        age: age.value as VictimValues['age'],
        sex: sex.value as VictimValues['sex'],
        triage: triage.value as VictimValues['triage'],
        notes: notes.value,
    });
}
</script>

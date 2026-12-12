<template>
    <!-- ATAK's quick edit panel: what can be said about a marker as it is placed -->
    <div class='card card-body mb-2 wasp-report'>
        <div class='d-flex align-items-center gap-2 mb-2'>
            <WaspIcon
                :api='api'
                :name='iconName'
                :size='40'
            />
            <div class='fw-bold'>
                {{ item.name }}
            </div>
        </div>
        <TablerEnum
            v-if='item.kind === "structure"'
            v-model='structureLabel'
            label='Building type'
            :options='STRUCTURE_TYPES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='item.kind === "structure"'
            v-model='constructionLabel'
            class='mt-2'
            label='Construction type'
            :options='CONSTRUCTION_TYPES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='item.kind === "vehicle"'
            v-model='vehicleLabel'
            label='Vehicle type'
            :options='VEHICLE_TYPES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='item.kind === "shelter"'
            v-model='shelterLabel'
            label='Health state'
            :options='SHELTER_STATES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='item.kind === "hazard"'
            v-model='hazardLabel'
            label='Hazard type'
            :options='HAZARD_TYPES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='stateOptions.length > 1'
            v-model='stateLabel'
            label='State'
            :options='stateOptions.map((o) => o.label)'
        />
        <template v-if='item.kind === "victim"'>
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
        </template>
        <TablerInput
            v-if='item.kind !== "victim"'
            v-model='notes'
            :class='hasChoice ? "mt-2" : ""'
            label='Details'
            :rows='3'
        />
        <TablerInput
            v-if='hasHazards'
            v-model='hazards'
            class='mt-2'
            label='Hazards'
        />
        <div
            v-if='hasCounts'
            class='mt-3'
        >
            <WaspVictimCounts v-model='counts' />
            <div class='small text-secondary mt-1'>
                Up to {{ MAX_BULK }} in all. Confirmed victims and fatalities are added as records you can fill in later.
            </div>
        </div>
        <div class='btn-list mt-3'>
            <button
                type='button'
                class='btn btn-primary'
                @click='submit'
            >
                Place on the map
            </button>
            <button
                type='button'
                class='btn'
                @click='emit("cancel")'
            >
                Back
            </button>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import { TablerEnum, TablerInput } from '@tak-ps/vue-tabler';
import type { PluginAPI } from '@tak-ps/cloudtak';
import WaspIcon from './WaspIcon.vue';
import WaspToggle from './WaspToggle.vue';
import WaspVictimCounts from './WaspVictimCounts.vue';
import type { BulkCounts } from './WaspVictimCounts.vue';
import { itemIconName } from './palette.ts';
import type { PaletteItem } from './palette.ts';
import type { PlacementDetails } from './create.ts';
import { CONSTRUCTION_TYPES, HAZARD_TYPES, MOVEMENT, AGE, SEX, SHELTER_STATES, STRUCTURE_TYPES, TRIAGE, VEHICLE_TYPES } from './kinds.ts';
import type { Choice } from './kinds.ts';
import { OTHER_KINDS } from './other-kinds.ts';
import { MAX_BULK } from './victims.ts';
const props = defineProps<{ api: PluginAPI; item: PaletteItem }>();
const emit = defineEmits<{ submit: [details: PlacementDetails]; cancel: [] }>();
const labelFor = (choices: Choice[], value: string | undefined): string => (choices.find((c) => c.value === value) ?? choices[0]).label;
const valueFor = (choices: Choice[], label: string): string => (choices.find((c) => c.label === label) ?? choices[0]).value;
const structureLabel = ref(labelFor(STRUCTURE_TYPES, props.item.type));
const constructionLabel = ref(labelFor(CONSTRUCTION_TYPES, undefined));
const vehicleLabel = ref(labelFor(VEHICLE_TYPES, props.item.type));
const shelterLabel = ref(labelFor(SHELTER_STATES, props.item.state));
const hazardLabel = ref(labelFor(HAZARD_TYPES, props.item.type));
/** An other marker's workflow: the kinds it can be, with the one the palette has first */
const other = props.item.kind === 'other' ? OTHER_KINDS[props.item.cotType ?? ''] : undefined;
const stateOptions = other
    ? [...new Set([props.item.cotType, ...(other.workflow ?? [])])].filter((t): t is string => !!t && !!OTHER_KINDS[t]).map((t) => ({ cotType: t, label: OTHER_KINDS[t].name }))
    : [];
const stateLabel = ref(other?.name ?? '');
const chosenCotType = computed(() => stateOptions.find((o) => o.label === stateLabel.value)?.cotType ?? props.item.cotType);
const movement = ref('UNKNOWN');
const age = ref('UNKNOWN');
const sex = ref('UNKNOWN');
const triage = ref('UNKNOWN');
const notes = ref<string | number | undefined>('');
const hazards = ref<string | number | undefined>('');
const counts = ref<BulkCounts>({ potential: 0, confirmed: 0, fatalPotential: 0, fatalConfirmed: 0 });
/** The kinds that have a place for hazards and for victims, as in ATAK's panels. An other marker has them by its type, so not a fire hydrant */
const hasHazards = computed(() => ['structure', 'vehicle'].includes(props.item.kind) || !!OTHER_KINDS[chosenCotType.value ?? '']?.hazard);
const hasCounts = computed(() => ['structure', 'vehicle', 'shelter'].includes(props.item.kind) || !!OTHER_KINDS[chosenCotType.value ?? '']?.victims);
const hasChoice = computed(() => ['structure', 'vehicle', 'shelter', 'hazard'].includes(props.item.kind) || stateOptions.length > 1);
/** The picture follows the choices, as the marker will */
const iconName = computed(() => {
    const choice = { ...props.item };
    if (props.item.kind === 'structure') choice.type = valueFor(STRUCTURE_TYPES, structureLabel.value);
    if (props.item.kind === 'shelter') choice.state = valueFor(SHELTER_STATES, shelterLabel.value);
    if (props.item.kind === 'hazard') choice.type = valueFor(HAZARD_TYPES, hazardLabel.value);
    if (props.item.kind === 'other') choice.cotType = chosenCotType.value;
    return itemIconName(choice);
});
function submit() {
    const details: PlacementDetails = {};
    const text = String(notes.value ?? '');
    if (text.trim()) details.notes = text;
    if (hasHazards.value && String(hazards.value ?? '').trim()) details.hazards = String(hazards.value);
    if (props.item.kind === 'structure') {
        details.structureType = valueFor(STRUCTURE_TYPES, structureLabel.value);
        details.constructionType = valueFor(CONSTRUCTION_TYPES, constructionLabel.value);
    }
    if (props.item.kind === 'vehicle') details.vehicleType = valueFor(VEHICLE_TYPES, vehicleLabel.value);
    if (props.item.kind === 'shelter') details.shelterState = valueFor(SHELTER_STATES, shelterLabel.value);
    if (props.item.kind === 'hazard') details.hazardType = valueFor(HAZARD_TYPES, hazardLabel.value);
    if (props.item.kind === 'other' && chosenCotType.value) details.cotType = chosenCotType.value;
    if (props.item.kind === 'victim') details.victim = { movement: movement.value, age: age.value, sex: sex.value, triage: triage.value };
    const c = counts.value;
    if (hasCounts.value && (c.potential || c.confirmed || c.fatalPotential || c.fatalConfirmed)) details.counts = { ...c };
    emit('submit', details);
}
</script>

<template>
    <!-- ATAK's Structure Information dialog, with the hazards that ATAK asks for in a dialog of their own -->
    <div class='card card-body mb-3 wasp-report'>
        <template v-if='isStructure'>
            <TablerEnum
                v-model='damage'
                label='Damage Level'
                :options='DAMAGE_OPTIONS.map((o) => o.label)'
            />
            <TablerEnum
                v-model='typeLabel'
                class='mt-2'
                label='Building Type'
                :options='TYPE_OPTIONS.map((o) => o.label)'
            />
            <TablerEnum
                v-model='constructionLabel'
                class='mt-2'
                label='Construction Type'
                :options='CONSTRUCTION_OPTIONS.map((o) => o.label)'
            />

            <div class='mt-3 fw-bold'>
                Floors
            </div>
            <div class='row g-2 align-items-center'>
                <div class='col-6'>
                    <div class='small text-secondary'>
                        Above ground
                    </div>
                    <div
                        class='small'
                        v-text='`Up to the ${aboveName(above, naming).toLowerCase()}`'
                    />
                    <div class='d-flex align-items-center gap-2'>
                        <button
                            type='button'
                            class='btn'
                            aria-label='One floor less above ground'
                            :disabled='above <= 1'
                            @click='above--'
                        >
                            -
                        </button>
                        <span
                            class='fs-3 text-center flex-grow-1'
                            v-text='above'
                        />
                        <button
                            type='button'
                            class='btn'
                            aria-label='One floor more above ground'
                            :disabled='above >= MAX_FLOORS'
                            @click='above++'
                        >
                            +
                        </button>
                    </div>
                </div>
                <div class='col-6'>
                    <div class='small text-secondary'>
                        Below ground
                    </div>
                    <div
                        class='small'
                        v-text='below ? `Down to ${belowName(below, naming).toLowerCase()}` : "No basement"'
                    />
                    <div class='d-flex align-items-center gap-2'>
                        <button
                            type='button'
                            class='btn'
                            aria-label='One floor less below ground'
                            :disabled='below <= 0'
                            @click='below--'
                        >
                            -
                        </button>
                        <span
                            class='fs-3 text-center flex-grow-1'
                            v-text='below'
                        />
                        <button
                            type='button'
                            class='btn'
                            aria-label='One floor more below ground'
                            :disabled='below >= MAX_FLOORS'
                            @click='below++'
                        >
                            +
                        </button>
                    </div>
                </div>
            </div>

            <div class='mt-3 fw-bold'>
                Best Entry
            </div>
            <div class='d-flex flex-wrap align-items-center gap-3'>
                <WaspEntryBox
                    v-model='wall'
                    :editable='true'
                    @update:model-value='otherWall = ""'
                />
                <div class='flex-grow-1'>
                    <TablerInput
                        v-model='otherWall'
                        label='Other entry point'
                        description='Use this when the way in is not one of the four walls, for example the garage door or a gap in the fence.'
                        placeholder='Garage door'
                        @update:model-value='typedWall'
                    />
                </div>
            </div>
            <TablerEnum
                v-model='levelLabel'
                class='mt-2'
                label='Level'
                :options='levels.map((l) => levelName(l, naming))'
            />
        </template>

        <TablerEnum
            v-if='wasp.kind === "hazard"'
            v-model='hazardLabel'
            label='Hazard type'
            :options='HAZARD_TYPES.map((c) => c.label)'
        />
        <TablerEnum
            v-if='wasp.kind === "shelter"'
            v-model='shelterLabel'
            label='Health state'
            :options='SHELTER_STATES.map((c) => c.label)'
        />
        <template v-if='wasp.kind === "vehicle"'>
            <TablerEnum
                v-model='vehicleTypeLabel'
                label='Vehicle type'
                :options='VEHICLE_TYPES.map((c) => c.label)'
            />
            <div class='row g-2 mt-1'>
                <div class='col-6'>
                    <TablerInput
                        v-model='make'
                        label='Make'
                    />
                </div>
                <div class='col-6'>
                    <TablerInput
                        v-model='model'
                        label='Model'
                    />
                </div>
                <div class='col-6'>
                    <TablerInput
                        v-model='year'
                        label='Year'
                    />
                </div>
                <div class='col-6'>
                    <TablerInput
                        v-model='license'
                        label='Licence'
                    />
                </div>
            </div>
        </template>
        <!-- An other marker moves through its workflow, and may have a subtype -->
        <template v-if='otherNow'>
            <TablerEnum
                v-if='stateOptions.length > 1'
                v-model='stateLabel'
                label='State'
                :options='stateOptions.map((o) => o.label)'
            />
            <TablerEnum
                v-if='subtypeOptions.length'
                v-model='subtypeLabel'
                class='mt-2'
                label='Subtype'
                :options='[NO_SUBTYPE, ...subtypeOptions.map((o) => o.name)]'
            />
        </template>
        <TablerInput
            v-model='notes'
            :class='isStructure || otherNow || ["hazard", "shelter", "vehicle"].includes(wasp.kind) ? "mt-3" : ""'
            label='Notes'
            :rows='4'
        />
        <TablerInput
            v-if='hasHazards'
            v-model='hazards'
            class='mt-2'
            label='Hazards'
        />

        <div class='btn-list mt-3'>
            <button
                type='button'
                class='btn btn-primary'
                :disabled='busy'
                @click='submit'
            >
                {{ busy ? "Saving" : "Save" }}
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
import { computed, ref, watch } from 'vue';
import { TablerEnum, TablerInput, TablerInlineAlert } from '@tak-ps/vue-tabler';
import { MAX_FLOORS } from './edit.ts';
import WaspEntryBox from './WaspEntryBox.vue';
import { aboveName, belowName, levelName } from './floors.ts';
import { useFloorNaming } from './settings.ts';
import type { ObjectValues, StructureValues } from './edit.ts';
import { OTHER_KINDS } from './other-kinds.ts';
import { HAZARD_TYPES, SHELTER_STATES, VEHICLE_TYPES } from './kinds.ts';
import type { Choice } from './kinds.ts';
import type { WaspObject } from './schema.ts';

const props = defineProps<{ wasp: WaspObject; busy: boolean; error?: string }>();
const emit = defineEmits<{ submit: [values: ObjectValues]; cancel: [] }>();

/** The choices in ATAK's words, with the value each is stored as */
const DAMAGE_OPTIONS: { label: string; value: StructureValues['damageLevel'] }[] = [
    { label: 'No Damage Structure', value: 'NONE' },
    { label: 'Light Damage Structure', value: 'LIGHT' },
    { label: 'Heavy Damage Structure', value: 'HEAVY' },
    { label: 'Destroyed Structure', value: 'DESTROYED' },
];
const TYPE_OPTIONS: { label: string; value: StructureValues['type'] }[] = [
    { label: 'Not Set', value: 'NOT_SET' },
    { label: 'Residential Single', value: 'RESIDENTIAL_SINGLE' },
    { label: 'Residential Multi', value: 'RESIDENTIAL_MULTI' },
];
const CONSTRUCTION_OPTIONS: { label: string; value: StructureValues['constructionType'] }[] = [
    { label: 'Not Set', value: 'NOT_SET' },
    { label: 'Wood', value: 'WOOD' },
    { label: 'Steel', value: 'STEEL' },
    { label: 'Concrete', value: 'CONCRETE' },
    { label: 'Masonry', value: 'MASONRY' },
];
const WALLS = ['A', 'B', 'C', 'D'];
const NO_SUBTYPE = 'None';

const isStructure = computed(() => props.wasp.kind === 'structure');

/** An other marker: the kind it is now, which kinds it can change to, and the subtypes of the one chosen */
const otherNow = props.wasp.kind === 'other' ? OTHER_KINDS[props.wasp.fields.yamlCotType ?? ''] : undefined;
const stateOptions = otherNow
    ? [...new Set([props.wasp.fields.yamlCotType, ...(otherNow.workflow ?? [])])].filter((t): t is string => !!t && !!OTHER_KINDS[t]).map((t) => ({ cotType: t, label: OTHER_KINDS[t].name }))
    : [];
const stateLabel = ref(otherNow?.name ?? '');
const chosenCotType = computed(() => stateOptions.find((o) => o.label === stateLabel.value)?.cotType ?? props.wasp.fields.yamlCotType ?? '');
const subtypeOptions = computed(() => OTHER_KINDS[chosenCotType.value]?.subtypes ?? []);
/** A structure and a vehicle have hazards, an other marker only when its type does, as in ATAK. Hazards already on it stay editable */
const hasHazards = computed(() => ['structure', 'vehicle'].includes(props.wasp.kind) || (props.wasp.kind === 'other' && (!!OTHER_KINDS[chosenCotType.value]?.hazard || !!props.wasp.hazards)));
const wasSubtype = props.wasp.fields.subtype;
const subtypeLabel = ref(otherNow?.subtypes?.find((x) => x.id === wasSubtype)?.name ?? NO_SUBTYPE);
// A subtype the chosen state does not have is dropped, as in ATAK
watch(chosenCotType, () => {
    if (!subtypeOptions.value.some((o) => o.name === subtypeLabel.value)) subtypeLabel.value = NO_SUBTYPE;
});
/** The choice of a kind of object, by what it is now. What nobody set is the first one */
const labelFor = (choices: Choice[], value: string | undefined): string => (choices.find((c) => c.value === value) ?? choices[0]).label;
const valueFor = (choices: Choice[], label: string): string => (choices.find((c) => c.label === label) ?? choices[0]).value;
const hazardLabel = ref(labelFor(HAZARD_TYPES, props.wasp.fields.hazardType));
const shelterLabel = ref(labelFor(SHELTER_STATES, props.wasp.fields.healthState));
const vehicleTypeLabel = ref(labelFor(VEHICLE_TYPES, props.wasp.fields.vehicleType));
const text = (value: string | undefined): string => (value && !['EMPTY', 'NOT_SET', 'UNKNOWN'].includes(value) ? value : '');
const make = ref(text(props.wasp.fields.make));
const model = ref(text(props.wasp.fields.model));
const year = ref(text(props.wasp.fields.year));
const license = ref(text(props.wasp.fields.license));
/** Start from what the object is now */
const f = props.wasp.fields;
const labelOf = <T extends string>(options: { label: string; value: T }[], value: string | undefined, fallback: T): string =>
    (options.find((o) => o.value === value) ?? options.find((o) => o.value === fallback))!.label;
const valueOf = <T extends string>(options: { label: string; value: T }[], label: string): T => options.find((o) => o.label === label)!.value;

const damage = ref(labelOf(DAMAGE_OPTIONS, f.damageLevel === 'NO' ? 'NONE' : f.damageLevel, 'NONE'));
const typeLabel = ref(labelOf(TYPE_OPTIONS, f.type, 'NOT_SET'));
const constructionLabel = ref(labelOf(CONSTRUCTION_OPTIONS, f.constructionType, 'NOT_SET'));
const above = ref(Math.max(1, props.wasp.floors.filter((x) => x.aboveGround).length));
const below = ref(props.wasp.floors.filter((x) => !x.aboveGround).length);
const notes = ref(props.wasp.notes ?? '');
const hazards = ref(props.wasp.hazards ?? '');

const entryWall = props.wasp.entry?.wall ?? '';
const wall = ref(WALLS.includes(entryWall) ? entryWall : '');
const otherWall = ref(WALLS.includes(entryWall) ? '' : entryWall);
const naming = useFloorNaming();
const levelLabel = ref(levelName(props.wasp.entry?.level ?? 1, naming.value));

/** The floors one can enter on: the top one down to 1, then the basements */
const levels = computed(() => [
    ...Array.from({ length: above.value }, (_, i) => above.value - i),
    ...Array.from({ length: below.value }, (_, i) => -(i + 1)),
]);
// A level that no longer exists falls back to the ground floor, as in ATAK
const levelNumber = () => levels.value.find((l) => levelName(l, naming.value) === levelLabel.value);
watch(levels, () => {
    if (levelNumber() === undefined) levelLabel.value = levelName(1, naming.value);
});

/** A wall and another reference point exclude each other. Choosing a wall clears the text, typing clears the wall */
function typedWall(value: string | number | undefined) {
    if (String(value ?? '').trim()) wall.value = '';
}

function submit() {
    const base: ObjectValues = { notes: notes.value, ...(hasHazards.value ? { hazards: hazards.value } : {}) };
    if (otherNow) {
        base.other = { cotType: chosenCotType.value, subtype: subtypeOptions.value.find((o) => o.name === subtypeLabel.value)?.id ?? null };
    }
    if (props.wasp.kind === 'hazard') base.hazardType = valueFor(HAZARD_TYPES, hazardLabel.value);
    if (props.wasp.kind === 'shelter') base.shelterState = valueFor(SHELTER_STATES, shelterLabel.value);
    if (props.wasp.kind === 'vehicle') {
        base.vehicle = { vehicleType: valueFor(VEHICLE_TYPES, vehicleTypeLabel.value), make: String(make.value ?? ''), model: String(model.value ?? ''), year: String(year.value ?? ''), license: String(license.value ?? '') };
    }
    if (!isStructure.value) {
        emit('submit', base);
        return;
    }
    emit('submit', {
        ...base,
        structure: {
            damageLevel: valueOf(DAMAGE_OPTIONS, damage.value),
            type: valueOf(TYPE_OPTIONS, typeLabel.value),
            constructionType: valueOf(CONSTRUCTION_OPTIONS, constructionLabel.value),
            floorsAbove: above.value,
            floorsBelow: below.value,
            entryWall: String(otherWall.value).trim() || wall.value,
            entryLevel: levelNumber() ?? 1,
        },
    });
}
</script>

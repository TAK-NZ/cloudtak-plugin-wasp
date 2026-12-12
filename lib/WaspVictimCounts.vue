<template>
    <!-- ATAK's counters of victims and fatalities, each a potential one or a confirmed one -->
    <div>
        <div class='fw-bold small text-secondary mb-1'>
            Victims
        </div>
        <div
            v-for='row in VICTIM_ROWS'
            :key='row.key'
            class='d-flex align-items-center gap-2 mb-1'
        >
            <span class='flex-grow-1'>{{ row.label }}</span>
            <button
                type='button'
                class='btn'
                :aria-label='`One ${row.label.toLowerCase()} less`'
                :disabled='modelValue[row.key] <= 0'
                @click='change(row.key, -1)'
            >
                -
            </button>
            <span
                class='fs-3 text-center'
                style='min-width: 2.5rem'
                v-text='modelValue[row.key]'
            />
            <button
                type='button'
                class='btn'
                :aria-label='`One ${row.label.toLowerCase()} more`'
                :disabled='total >= MAX_BULK'
                @click='change(row.key, 1)'
            >
                +
            </button>
        </div>
        <div class='fw-bold small text-secondary mt-2 mb-1'>
            Fatalities
        </div>
        <div
            v-for='row in FATAL_ROWS'
            :key='row.key'
            class='d-flex align-items-center gap-2 mb-1'
        >
            <span class='flex-grow-1'>{{ row.label }}</span>
            <button
                type='button'
                class='btn'
                :aria-label='`One ${row.label.toLowerCase()} fatality less`'
                :disabled='modelValue[row.key] <= 0'
                @click='change(row.key, -1)'
            >
                -
            </button>
            <span
                class='fs-3 text-center'
                style='min-width: 2.5rem'
                v-text='modelValue[row.key]'
            />
            <button
                type='button'
                class='btn'
                :aria-label='`One ${row.label.toLowerCase()} fatality more`'
                :disabled='total >= MAX_BULK'
                @click='change(row.key, 1)'
            >
                +
            </button>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed } from 'vue';
import { MAX_BULK } from './victims.ts';
export interface BulkCounts {
    potential: number;
    confirmed: number;
    fatalPotential: number;
    fatalConfirmed: number;
}
const props = defineProps<{ modelValue: BulkCounts }>();
const emit = defineEmits<{ 'update:modelValue': [counts: BulkCounts] }>();
const total = computed(() => props.modelValue.potential + props.modelValue.confirmed + props.modelValue.fatalPotential + props.modelValue.fatalConfirmed);
const VICTIM_ROWS = [{ key: 'potential', label: 'Potential' }, { key: 'confirmed', label: 'Confirmed' }] as const;
const FATAL_ROWS = [{ key: 'fatalPotential', label: 'Potential' }, { key: 'fatalConfirmed', label: 'Confirmed' }] as const;
function change(key: keyof BulkCounts, by: number) {
    emit('update:modelValue', { ...props.modelValue, [key]: Math.max(0, props.modelValue[key] + by) });
}
</script>

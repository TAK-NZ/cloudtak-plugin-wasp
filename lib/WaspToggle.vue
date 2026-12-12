<template>
    <!-- One of a few values, as ATAK's toggle button rows. Wraps on a narrow screen -->
    <div
        class='d-flex flex-wrap gap-1'
        role='radiogroup'
        :aria-label='label'
    >
        <button
            v-for='option in options'
            :key='option.value'
            type='button'
            role='radio'
            class='btn flex-grow-1'
            :class='modelValue === option.value ? "btn-primary" : "btn-outline-secondary"'
            :style='modelValue === option.value && option.colour ? `background-color: ${option.colour}; border-color: ${option.colour}; color: ${option.text ?? "#fff"}` : undefined'
            :aria-checked='modelValue === option.value'
            @click='emit("update:modelValue", option.value)'
            v-text='option.label'
        />
    </div>
</template>
<script setup lang='ts'>
export interface ToggleOption {
    value: string;
    label: string;
    /** The colour of the button when it is chosen */
    colour?: string;
    text?: string;
}
defineProps<{ modelValue: string; options: ToggleOption[]; label: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

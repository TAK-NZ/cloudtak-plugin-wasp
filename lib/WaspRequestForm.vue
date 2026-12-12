<template>
    <!-- ATAK's Create Request dialog -->
    <div class='card card-body mb-2 wasp-report'>
        <div class='fw-bold mb-2'>
            {{ title }}
        </div>
        <TablerInput
            v-model='need'
            label='Needs'
            placeholder='List Personnel, Equipment or Supplies'
        />
        <TablerInput
            v-model='notes'
            class='mt-2'
            label='Notes'
            :rows='3'
        />
        <div class='btn-list mt-3'>
            <button
                type='button'
                class='btn btn-primary'
                :disabled='busy'
                @click='emit("submit", { need: String(need ?? ""), notes: String(notes ?? "") })'
            >
                {{ busy ? "Requesting" : "Request" }}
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
            title='Could not send'
            :description='error'
        />
    </div>
</template>

<script setup lang='ts'>
import { ref } from 'vue';
import { TablerInput, TablerInlineAlert } from '@tak-ps/vue-tabler';

defineProps<{ title: string; busy: boolean; error?: string }>();
const emit = defineEmits<{ submit: [request: { need: string; notes: string }]; cancel: [] }>();

const need = ref<string | number | undefined>('');
const notes = ref<string | number | undefined>('');
</script>

<template>
    <!-- The picture of a marker, from the iconset the server holds. An empty square stands in until it is there -->
    <img
        v-if='src'
        :src='src'
        :width='size'
        :height='size'
        alt=''
        draggable='false'
        class='flex-shrink-0'
        style='object-fit: contain'
    >
    <span
        v-else
        class='d-inline-block flex-shrink-0'
        :style='`width: ${size}px; height: ${size}px`'
        aria-hidden='true'
    />
</template>

<script setup lang='ts'>
import { ref, watch } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { iconsOf } from './host.ts';

const props = withDefaults(defineProps<{ api: PluginAPI; name?: string; size?: number }>(), { name: undefined, size: 40 });
const src = ref<string | undefined>();

watch(() => props.name, async (name) => {
    src.value = undefined;
    if (!name) return;
    try {
        const url = await iconsOf(props.api)?.url(name);
        // Another icon may have been asked for while this one loaded
        if (props.name === name) src.value = url;
    } catch {
        src.value = undefined;
    }
}, { immediate: true });
</script>

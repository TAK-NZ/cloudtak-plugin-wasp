<template>
    <!--
        The same tabs CloudTAK uses on a marker's page (PropertyTabs): an icon, the label and a blue count. The names always
        show. When the row is wider than the screen it scrolls sideways, and the open tab is brought into view
    -->
    <ul
        ref='list'
        class='nav nav-tabs flex-nowrap mb-3 wasp-tabs'
        role='tablist'
    >
        <li
            v-for='tab of tabs'
            :key='tab.key'
            class='nav-item flex-shrink-0'
            role='presentation'
        >
            <button
                type='button'
                role='tab'
                class='nav-link d-flex align-items-center gap-1 px-2 py-2'
                :class='{ active: tab.key === modelValue }'
                :aria-selected='tab.key === modelValue'
                @click='emit("update:modelValue", tab.key)'
            >
                <WaspGlyph
                    v-if='tab.glyph'
                    :name='tab.glyph'
                    :size='18'
                />
                <component
                    :is='tab.icon'
                    v-else-if='tab.icon'
                    :size='18'
                    stroke='1.5'
                />
                <span
                    class='wasp-tabs-label'
                    v-text='tab.label'
                />
                <TablerBadge
                    v-if='tab.count'
                    background-color='rgba(59, 130, 246, 0.15)'
                    border-color='rgba(59, 130, 246, 0.4)'
                    text-color='#3b82f6'
                >
                    {{ tab.count }}
                </TablerBadge>
            </button>
        </li>
    </ul>
</template>

<script setup lang='ts'>
import { nextTick, onMounted, ref, watch } from 'vue';
import type { Component } from 'vue';
import { TablerBadge } from '@tak-ps/vue-tabler';
import WaspGlyph from './WaspGlyph.vue';

export interface WaspTab {
    key: string;
    label: string;
    /** One of the plugin's own glyphs */
    glyph?: 'request' | 'victim' | 'search';
    /** Otherwise an icon component */
    icon?: Component;
    /** Shown after the label when it is not zero */
    count?: number;
}

const props = defineProps<{ modelValue: string; tabs: WaspTab[] }>();
const emit = defineEmits<{ 'update:modelValue': [key: string] }>();

const list = ref<HTMLElement>();

/** Bring the open tab into view, which matters when the row is wider than the screen */
async function reveal(): Promise<void> {
    await nextTick();
    const row = list.value;
    const tab = row?.querySelector<HTMLElement>('.nav-link.active');
    if (!row || !tab) return;
    // Move the row itself, so the page does not scroll with it
    const a = tab.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (a.left < r.left) row.scrollLeft -= r.left - a.left + 8;
    else if (a.right > r.right) row.scrollLeft += a.right - r.right + 8;
}

onMounted(reveal);
watch(() => props.modelValue, reveal);
</script>

<style scoped>
.wasp-tabs {
    overflow-x: auto;
    overflow-y: hidden;
    /* A phone shows the swipe by cutting the last tab, not by a scroll bar */
    scrollbar-width: none;
}
.wasp-tabs::-webkit-scrollbar {
    display: none;
}
.wasp-tabs .nav-link {
    white-space: nowrap;
}
</style>

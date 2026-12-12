<template>
    <!-- Drawn here, in the shapes WASP uses, so no artwork of WASP's is copied -->
    <svg
        :width='size'
        :height='size'
        viewBox='0 0 32 32'
        role='img'
        :aria-label='label'
        class='flex-shrink-0'
    >
        <title>{{ label }}</title>

        <template v-if='name === "hazard" || name === "no-hazard"'>
            <polygon
                points='16,1.5 30.5,16 16,30.5 1.5,16'
                :fill='name === "hazard" ? "#e03131" : "#868e96"'
                stroke='#1d273b'
                stroke-width='1.6'
                stroke-linejoin='round'
            />
            <template v-if='name === "hazard"'>
                <rect
                    x='14.5'
                    y='7.5'
                    width='3'
                    height='11'
                    rx='1.5'
                    fill='#fff'
                />
                <circle
                    cx='16'
                    cy='22.8'
                    r='1.9'
                    fill='#fff'
                />
            </template>
        </template>

        <template v-else-if='name === "search"'>
            <rect
                x='3'
                y='3'
                width='26'
                height='26'
                rx='4'
                fill='#2b8fb3'
                stroke='#1d273b'
                stroke-width='1.6'
            />
            <path
                d='M9 9 L23 23 M23 9 L9 23'
                stroke='#fff'
                stroke-width='3.4'
                stroke-linecap='butt'
            />
        </template>

        <template v-else-if='name === "request" || name === "resolved"'>
            <rect
                x='3'
                y='3'
                width='26'
                height='26'
                rx='6'
                :fill='name === "request" ? "#f5a524" : "#8aa13b"'
                stroke='#1d273b'
                stroke-width='1.6'
            />
            <template v-if='name === "request"'>
                <rect
                    x='14.5'
                    y='8'
                    width='3'
                    height='10'
                    rx='1.5'
                    fill='#fff'
                />
                <circle
                    cx='16'
                    cy='22.4'
                    r='1.9'
                    fill='#fff'
                />
            </template>
            <path
                v-else
                d='M9 16.5 L14 21.5 L23 11'
                fill='none'
                stroke='#fff'
                stroke-width='3.2'
                stroke-linecap='round'
                stroke-linejoin='round'
            />
        </template>

        <template v-else>
            <!-- A victim, in the house ATAK draws for one inside a structure -->
            <path
                v-if='inside'
                d='M16 2 L29.5 13 V29.5 H2.5 V13 Z'
                fill='#e9ecef'
                stroke='#1d273b'
                stroke-width='1.6'
                stroke-linejoin='round'
            />
            <polygon
                v-if='shape === "diamond"'
                points='16,10.5 25.5,20 16,29.5 6.5,20'
                fill='#fff'
                stroke='#1d273b'
                stroke-width='1.6'
                stroke-linejoin='round'
            />
            <circle
                v-else
                cx='16'
                cy='20'
                r='8.5'
                :fill='fill'
                stroke='#1d273b'
                stroke-width='1.6'
            />
            <path
                d='M11.8 15.8 L16 25 L20.2 15.8'
                fill='none'
                stroke='#1d273b'
                stroke-width='2.6'
                stroke-linecap='round'
                stroke-linejoin='round'
            />
            <line
                v-if='bar'
                x1='5.5'
                y1='20'
                x2='26.5'
                y2='20'
                :stroke='bar'
                stroke-width='2.4'
            />
        </template>
    </svg>
</template>

<script setup lang='ts'>
import { computed } from 'vue';

const props = withDefaults(defineProps<{
    name: 'hazard' | 'no-hazard' | 'request' | 'resolved' | 'victim' | 'search';
    /** For a victim: the state it is in */
    state?: string;
    /** For a victim: drawn inside a house, as ATAK does for a victim in a structure */
    inside?: boolean;
    size?: number;
}>(), { size: 24, state: undefined, inside: true });

/** Potential victims are a diamond, confirmed ones a circle, and a fatality has a red bar through the diamond */
const shape = computed(() => (props.state === 'POTENTIAL' || props.state === 'FATAL_POTENTIAL' || props.state === 'FATAL_CONFIRMED' ? 'diamond' : 'circle'));
const bar = computed(() => (props.state === 'FATAL_POTENTIAL' ? '#e03131' : props.state === 'FATAL_CONFIRMED' ? '#1d273b' : ''));
const fill = computed(() => (props.state === 'RESCUED' ? '#b2f2bb' : props.state === 'FATAL_REMOVED' ? '#ced4da' : '#fff'));

const LABELS: Record<string, string> = {
    hazard: 'Hazard',
    'no-hazard': 'No hazard',
    request: 'Open request',
    resolved: 'Resolved request',
    search: 'Search',
};
const label = computed(() => (props.name === 'victim' ? `Victim${props.state ? `, ${props.state.toLowerCase().replace(/_/g, ' ')}` : ''}` : LABELS[props.name]));
</script>

<template>
    <!--
        The search marking ATAK draws for a structure: when the team went in on the left, when it came out at the top,
        the hazards on the right and the victims at the bottom. The X is dashed while the search is going, solid once it
        has ended, and has a circle through it when only part of the structure was searched
    -->
    <div
        class='search-x position-relative rounded border mb-2'
        role='img'
        :aria-label='`Search marking. ${summary}`'
    >
        <svg
            class='search-x-lines'
            viewBox='0 0 100 100'
            aria-hidden='true'
        >
            <g
                :stroke='lineColour'
                :stroke-width='status === "COMPLETE" || status === "PARTIAL" ? 7 : 4'
                :stroke-dasharray='status === "INCOMPLETE" ? "8 6" : undefined'
                stroke-linecap='butt'
                :opacity='search ? 1 : 0.3'
            >
                <line
                    x1='10'
                    y1='10'
                    x2='90'
                    y2='90'
                />
                <line
                    x1='90'
                    y1='10'
                    x2='10'
                    y2='90'
                />
            </g>
            <circle
                v-if='status === "PARTIAL"'
                cx='50'
                cy='50'
                r='17'
                fill='none'
                :stroke='lineColour'
                stroke-width='5'
            />
        </svg>

        <div class='quadrant top text-center'>
            <template v-if='search?.ended'>
                <div class='fw-bold'>
                    {{ search.team }}
                </div>
                <div>Ended {{ atakAgo(search.ended, now) }}</div>
                <div class='text-secondary'>
                    {{ atakTime(search.ended) }}
                </div>
            </template>
        </div>

        <div class='quadrant left text-center'>
            <template v-if='search?.started'>
                <div class='fw-bold'>
                    {{ search.team }}
                </div>
                <div>Started {{ atakAgo(search.started, now) }}</div>
                <div class='text-secondary'>
                    {{ atakTime(search.started) }}
                </div>
            </template>
            <div
                v-else
                class='text-secondary'
            >
                Not searched
            </div>
        </div>

        <div class='quadrant right text-center'>
            <WaspGlyph
                :name='wasp.hazards ? "hazard" : "no-hazard"'
                :size='36'
            />
            <div class='mt-1 text-break'>
                {{ wasp.hazards || 'No Hazard' }}
            </div>
        </div>

        <div class='quadrant bottom text-center'>
            <template v-if='living || dead'>
                <div class='fw-bold'>
                    L - {{ living }}
                </div>
                <div class='fw-bold'>
                    D - {{ dead }}
                </div>
            </template>
            <div
                v-else
                class='fw-bold'
            >
                None
            </div>
        </div>
    </div>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import WaspGlyph from './WaspGlyph.vue';
import { atakAgo, atakTime } from './labels.ts';
import { deadCount, latestSearch, livingCount } from './search.ts';
import type { WaspObject } from './schema.ts';

const props = defineProps<{ wasp: WaspObject; now: number }>();

const search = computed(() => latestSearch(props.wasp));
const status = computed(() => search.value?.status);
const living = computed(() => livingCount(props.wasp));
const dead = computed(() => deadCount(props.wasp));
const lineColour = computed(() => (status.value === 'INCOMPLETE' ? '#33b4e4' : '#9aa5b1'));
const summary = computed(() => `${search.value ? `Search ${String(status.value ?? '').toLowerCase()}` : 'Not searched'}, ${living.value} living, ${dead.value} dead`);
</script>

<style scoped>
.search-x {
    height: 320px;
    background: rgba(51, 180, 228, 0.06);
    font-size: 0.9rem;
    line-height: 1.3;
}
.search-x-lines {
    position: absolute;
    left: 50%;
    top: 50%;
    height: 78%;
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
}
.quadrant {
    position: absolute;
    max-width: 30%;
}
.top {
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    max-width: 40%;
}
.bottom {
    bottom: 8px;
    left: 50%;
    transform: translateX(-50%);
}
.left {
    left: 6px;
    top: 50%;
    transform: translateY(-50%);
}
.right {
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
}
</style>

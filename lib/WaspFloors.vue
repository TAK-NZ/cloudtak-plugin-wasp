<template>
    <!-- The building as it stands: the top floor first, the ground floor, the line of the ground, then the basements -->
    <div class='card mb-2'>
        <div class='card-header py-2'>
            <div class='card-title'>
                Floors ({{ floors.length }})
            </div>
        </div>
        <div class='list-group list-group-flush'>
            <div
                v-for='floor in above'
                :key='`up-${floor.level}`'
                class='list-group-item d-flex align-items-center py-2'
            >
                <span v-text='floorName(floor, naming)' />
                <span
                    v-if='entryLevel === floor.level'
                    class='badge bg-blue-lt ms-2'
                >Entry</span>
                <span class='ms-auto small text-secondary'>Above ground</span>
            </div>
            <div
                class='list-group-item py-1 d-flex align-items-center gap-2 wasp-ground'
                role='separator'
                aria-label='Ground level'
            >
                <span class='wasp-ground-line flex-grow-1' />
                <span class='small text-secondary'>Ground level</span>
                <span class='wasp-ground-line flex-grow-1' />
            </div>
            <div
                v-for='floor in below'
                :key='`down-${floor.level}`'
                class='list-group-item d-flex align-items-center py-2'
            >
                <span v-text='floorName(floor, naming)' />
                <span
                    v-if='entryLevel === -(floor.level ?? 0)'
                    class='badge bg-blue-lt ms-2'
                >Entry</span>
                <span class='ms-auto small text-secondary'>Below ground</span>
            </div>
        </div>
    </div>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import { floorName, stack } from './floors.ts';
import type { FloorNaming } from './settings.ts';
import type { WaspFloor } from './schema.ts';

const props = defineProps<{
    floors: WaspFloor[];
    naming: FloorNaming;
    /** The level of the best entry: 1 and up above ground, -1 and down below */
    entryLevel?: number;
}>();

const above = computed(() => stack(props.floors).above);
const below = computed(() => stack(props.floors).below);
</script>

<style scoped>
.wasp-ground {
    background: rgba(138, 161, 59, 0.1);
}
.wasp-ground-line {
    border-top: 2px solid #8aa13b;
}
</style>

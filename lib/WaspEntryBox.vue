<template>
    <!--
        The building seen from above, as ATAK draws the best entry: A is the wall on the street, at the bottom, and C is
        opposite it. B is on the left and D on the right. An arrow points at the wall chosen
    -->
    <div
        class='wasp-entry'
        :class='{ "wasp-entry-compact": !editable }'
        role='group'
        aria-label='Best entry'
    >
        <div class='wasp-entry-grid'>
            <component
                :is='editable ? "button" : "div"'
                v-for='w in WALLS'
                :key='w.id'
                :type='editable ? "button" : undefined'
                class='wasp-wall'
                :class='[`wasp-wall-${w.id}`, { "wasp-wall-on": modelValue === w.id, "wasp-wall-edit": editable }]'
                :aria-label='`Wall ${w.id}${w.id === "A" ? ", the street" : ""}`'
                :aria-pressed='editable ? modelValue === w.id : undefined'
                @click='editable && emit("update:modelValue", w.id)'
            >
                {{ w.id }}
            </component>
            <div class='wasp-building'>
                <span
                    v-if='modelValue'
                    class='wasp-arrow'
                    :class='`wasp-arrow-${modelValue}`'
                    aria-hidden='true'
                />
            </div>
            <div class='wasp-street small text-secondary'>
                (Street)
            </div>
        </div>
    </div>
</template>

<script setup lang='ts'>
defineProps<{
    /** `A` to `D`. Anything else, or empty, is no wall of the box */
    modelValue?: string;
    editable?: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [wall: string] }>();

const WALLS = [{ id: 'C' }, { id: 'B' }, { id: 'D' }, { id: 'A' }];
</script>

<style scoped>
/* The sizes are variables so the same box can be drawn small, to read, and large, to tap */
.wasp-entry {
    --cell: 44px;
    --bw: 88px;
    --bh: 60px;
    --arrow: 9px;
    /* Between the building and the arrow, and between the arrow and the letter */
    --gap: 6px;
}
.wasp-entry-compact {
    --cell: 26px;
    --bw: 54px;
    --bh: 36px;
    --arrow: 6px;
    --gap: 4px;
    font-size: 0.8rem;
}
/* Three columns and rows: the building in the middle with room around it for the arrow, the walls outside that */
.wasp-entry-grid {
    display: grid;
    grid-template-columns: var(--cell) calc(var(--bw) + 2 * (var(--arrow) + 2 * var(--gap))) var(--cell);
    grid-template-rows: var(--cell) calc(var(--bh) + 2 * (var(--arrow) + 2 * var(--gap))) var(--cell) auto;
    justify-content: center;
    align-items: center;
    justify-items: center;
}
.wasp-wall {
    width: var(--cell);
    height: var(--cell);
    border-radius: 6px;
    border: 1px solid transparent;
    background: transparent;
    color: inherit;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
}
.wasp-wall-edit {
    cursor: pointer;
    border-color: var(--tblr-border-color, #3c4a5f);
}
.wasp-wall-on {
    background: #206bc4;
    border-color: #206bc4;
    color: #fff;
}
.wasp-wall-C { grid-column: 2; grid-row: 1; }
.wasp-wall-B { grid-column: 1; grid-row: 2; }
.wasp-wall-D { grid-column: 3; grid-row: 2; }
.wasp-wall-A { grid-column: 2; grid-row: 3; }
.wasp-building {
    grid-column: 2;
    grid-row: 2;
    position: relative;
    box-sizing: content-box;
    width: var(--bw);
    height: var(--bh);
    border: 3px solid currentColor;
    border-radius: 3px;
}
.wasp-street {
    grid-column: 1 / 4;
    grid-row: 4;
    margin-top: -4px;
    white-space: nowrap;
}
/* A triangle against the chosen wall, pointing at it from the outside, a gap away from the wall and from the letter */
.wasp-arrow {
    position: absolute;
    width: 0;
    height: 0;
    border: var(--arrow) solid transparent;
}
.wasp-arrow-C { top: calc(var(--arrow) * -1 - var(--gap) - 3px); left: 50%; margin-left: calc(var(--arrow) * -1); border-top-color: currentColor; border-bottom-width: 0; }
.wasp-arrow-A { bottom: calc(var(--arrow) * -1 - var(--gap) - 3px); left: 50%; margin-left: calc(var(--arrow) * -1); border-bottom-color: currentColor; border-top-width: 0; }
.wasp-arrow-B { left: calc(var(--arrow) * -1 - var(--gap) - 3px); top: 50%; margin-top: calc(var(--arrow) * -1); border-left-color: currentColor; border-right-width: 0; }
.wasp-arrow-D { right: calc(var(--arrow) * -1 - var(--gap) - 3px); top: 50%; margin-top: calc(var(--arrow) * -1); border-right-color: currentColor; border-left-width: 0; }
</style>

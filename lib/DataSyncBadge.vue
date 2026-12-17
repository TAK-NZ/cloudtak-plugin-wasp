<template>
    <span
        class='badge'
        :class='tone(guid)'
        :title='`Data Sync ${name}`'
        v-text='name'
    />
</template>
<script setup lang='ts'>
import { tone } from './tone.ts';
/** The name of a Data Sync, in a colour that is the same wherever it is shown, to tell the Data Syncs of one list apart */
defineProps<{ guid: string; name: string }>();
</script>

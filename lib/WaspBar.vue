<template>
    <button
        type='button'
        class='btn btn-sm d-flex align-items-center gap-2'
        title='Open the WASP report of this marker'
        @click='open'
    >
        <IconHomeSearch
            :size='20'
            stroke='1.5'
        />
        <span>WASP report</span>
    </button>
</template>

<script setup lang='ts'>
import { useRoute, useRouter } from 'vue-router';
import { IconHomeSearch } from '@tabler/icons-vue';
import { DETAIL_ROUTE } from './constants.ts';

const route = useRoute();
const router = useRouter();

function open() {
    router.push({ name: DETAIL_ROUTE, params: { uid: String(route.params.uid) } });
}
</script>

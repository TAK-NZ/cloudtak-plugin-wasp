<template>
    <MenuTemplate
        :name='title'
        :back='true'
        @back='back'
    >
        <TablerLoading
            v-if='loading'
            desc='Loading'
        />
        <div
            v-else-if='!row'
            class='text-center text-secondary py-4'
        >
            This WASP report is no longer on the map.
        </div>
        <TablerInlineAlert
            v-else-if='"version" in row'
            severity='warning'
            title='Another WASP version'
            :description='`This marker uses WASP version ${row.version}. This plugin reads version 3.`'
        />
        <WaspReport
            v-else
            :id='row.id'
            :api='api'
            :report='row.wasp'
            :coordinates='row.coordinates'
            :icon='row.icon'
            :attachments='row.attachments'
            :mission='row.mission'
            :sync='row.sync'
        />
    </MenuTemplate>
</template>

<script setup lang='ts'>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { TablerLoading, TablerInlineAlert } from '@tak-ps/vue-tabler';
import type { PluginAPI } from '@tak-ps/cloudtak';
import MenuTemplate from './MenuTemplate.vue';
import WaspReport from './WaspReport.vue';
import { useWaspRow } from './state.ts';
import { LIST_ROUTE } from './constants.ts';

const props = defineProps<{ api: PluginAPI }>();
const route = useRoute();
const router = useRouter();
const { row, loading } = useWaspRow(props.api, String(route.params.uid));

const title = computed(() => (row.value ? row.value.callsign : 'WASP Report'));

function back() {
    router.push({ name: LIST_ROUTE });
}
</script>

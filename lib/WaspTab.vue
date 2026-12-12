<template>
    <div class='px-2 py-2'>
        <div
            v-if='!result'
            class='text-center text-secondary py-4'
        >
            This marker has no WASP report.
        </div>
        <TablerInlineAlert
            v-else-if='isUnsupported(result)'
            severity='warning'
            title='Another WASP version'
            :description='`This marker uses WASP version ${result.unsupportedVersion}. This plugin reads version 3.`'
        />
        <WaspReport
            v-else
            :id='feature.id'
            :api='api'
            :report='result'
            :coordinates='coordinates'
            :icon='icon'
            :attachments='attachments'
            :mission='mission'
            :sync='sync'
            :embedded='true'
        />
    </div>
</template>

<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import WaspReport from './WaspReport.vue';
import { parseWasp } from './parse.ts';
import { isUnsupported } from './schema.ts';
import type { WaspResult } from './schema.ts';
import { attachmentsOfProps, iconNameOf, useWaspRow } from './state.ts';

const props = defineProps<{
    api: PluginAPI;
    /** The marker the page shows, as the host hands it to a tab */
    feature: { id: string; properties: Record<string, unknown> };
}>();

/**
 * The page hands the tab a copy of the marker that it keeps current only for markers received live. A marker filed in a Data
 * Sync is stored apart, and a change made in ATAK would not show until the page was opened again. So the tab reads the
 * marker itself, from both stores, and shows what the page gave it only until that answers
 */
const { row } = useWaspRow(props.api, props.feature.id);
const result = computed<WaspResult | null>(() => {
    if (row.value) return 'wasp' in row.value ? row.value.wasp : { unsupportedVersion: row.value.version };
    return parseWasp(props.feature.properties);
});

/** The marker's picture. The stored copy is the current one, the page's copy stands in until it answers */
const icon = computed(() => (row.value && 'wasp' in row.value ? row.value.icon : undefined) ?? iconNameOf(props.feature.properties));
const attachments = computed(() => (row.value && 'wasp' in row.value ? row.value.attachments : undefined) ?? attachmentsOfProps(props.feature.properties));
const mission = computed(() => (row.value && 'wasp' in row.value ? row.value.mission : undefined));
const sync = computed(() => (row.value && 'wasp' in row.value ? row.value.sync : undefined));
/** `center` is the marker's own position as [lng, lat] */
const coordinates = computed<[number, number] | undefined>(() => {
    const center = props.feature.properties.center;
    return Array.isArray(center) && typeof center[0] === 'number' && typeof center[1] === 'number'
        ? [center[0], center[1]]
        : undefined;
});
</script>

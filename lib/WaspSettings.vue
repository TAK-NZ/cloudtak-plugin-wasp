<template>
    <MenuTemplate
        name='WASP Settings'
        :back='true'
        class='wasp-report'
        @back='router.push({ name: LIST_ROUTE })'
    >
        <div class='small text-secondary mb-2'>
            These are kept on this device, in this browser or app. They do not follow you to another device.
        </div>
        <div class='card mb-2'>
            <div class='card-body py-2'>
                <TablerEnum
                    v-model='namingLabel'
                    label='Floor names'
                    description='How floors are named on this device.'
                    :options='NAMING_LABELS'
                />
            </div>
        </div>
        <div class='card mb-2'>
            <div class='card-body py-2'>
                <TablerInput
                    :model-value='callsignName'
                    label='Name in callsigns'
                    description='The name in the callsigns of the markers you make. Leave it empty to use your own callsign.'
                    placeholder='Your callsign'
                    @update:model-value='setCallsignName'
                />
                <div class='small text-secondary mt-1'>
                    New markers are named like <span
                        class='font-monospace'
                        v-text='`NDS.${example}.001`'
                    />. Letters, digits and hyphens only, up to {{ MAX_NAME }}.
                </div>
            </div>
        </div>
        <div class='card mb-2'>
            <div class='card-body py-2'>
                <TablerToggle
                    :model-value='mapLabels'
                    label='Show victim and request counts on the map'
                    @update:model-value='saveSetting(MAP_LABELS_KEY, $event)'
                />
                <div class='small text-secondary mt-1'>
                    Under the callsign of a marker, as ATAK shows them: PV is potential victims, CV confirmed victims and Req open
                    requests.
                </div>
            </div>
        </div>
        <!-- Room for the list of choices to open downwards -->
        <div style='min-height: 12rem' />
    </MenuTemplate>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { TablerEnum, TablerInput, TablerToggle } from '@tak-ps/vue-tabler';
import type { PluginAPI } from '@tak-ps/cloudtak';
import MenuTemplate from './MenuTemplate.vue';
import { CALLSIGN_NAME_KEY, FLOOR_NAMING_KEY, MAP_LABELS_KEY, saveSetting, useCallsignName, useFloorNaming, useMapLabels } from './settings.ts';
import { callsignName as clean, MAX_NAME } from './create.ts';
import { myCallsign } from './state.ts';
import type { FloorNaming } from './settings.ts';
import { LIST_ROUTE } from './constants.ts';
const props = defineProps<{ api: PluginAPI }>();
const router = useRouter();
/** The name typed, kept on this device, and what a callsign gets from it */
const callsignName = useCallsignName();
const mapLabels = useMapLabels();
const mine = ref<string | undefined>();
onMounted(async () => { mine.value = await myCallsign(props.api); });
const example = computed(() => clean(mine.value, callsignName.value));
function setCallsignName(value: string | number | undefined) {
    saveSetting<string>(CALLSIGN_NAME_KEY, String(value ?? ''));
}
const NAMING: { value: FloorNaming; label: string }[] = [
    { value: 'nz', label: 'Ground floor, 1st floor, 2nd floor (NZ)' },
    { value: 'us', label: '1st floor, 2nd floor, 3rd floor (US)' },
    { value: 'atak', label: 'Floor 1, Floor 2, Floor 3 (as in ATAK)' },
];
const NAMING_LABELS = NAMING.map((n) => n.label);
const naming = useFloorNaming();
const namingLabel = computed({
    get: () => (NAMING.find((n) => n.value === naming.value) ?? NAMING[0]).label,
    set: (label: string) => saveSetting<FloorNaming>(FLOOR_NAMING_KEY, NAMING.find((n) => n.label === label)?.value ?? 'nz'),
});
</script>

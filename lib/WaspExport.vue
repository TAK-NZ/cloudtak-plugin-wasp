<template>
    <div class='card mb-2'>
        <div class='card-header py-2'>
            <div class='card-title'>
                {{ exportTitle(rows.length, total, narrowed) }}
            </div>
        </div>
        <div class='card-body py-2'>
            <div class='small text-secondary mb-2'>
                Exports the markers listed below. Change the search or filters to change what is exported.
            </div>
            <TablerInlineAlert
                v-if='error'
                severity='danger'
                title='Export failed'
                :description='error'
            />
            <TablerInlineAlert
                v-if='done'
                severity='success'
                title='Done'
                :description='done'
            />
            <div class='d-flex flex-column gap-2'>
                <div>
                    <div class='fw-bold small text-secondary mb-1'>
                        TAK data package (.zip)
                    </div>
                    <div class='btn-list'>
                        <button
                            type='button'
                            class='btn flex-fill'
                            :disabled='busy || !rows.length || !canPackage'
                            @click='dataPackage'
                        >
                            {{ busy && !publishing ? 'Making the package…' : `Download ${markerCount(rows.length)}` }}
                        </button>
                        <button
                            v-if='canPublish'
                            type='button'
                            class='btn flex-fill'
                            :class='{ active: publishOpen }'
                            :disabled='busy || !rows.length'
                            @click='togglePublish'
                        >
                            Publish to channels
                        </button>
                    </div>
                    <div class='small text-secondary mt-1'>
                        <template v-if='canPackage'>
                            For ATAK, WinTAK and iTAK. Every detail of each marker, and its photos.
                        </template>
                        <template v-else>
                            This CloudTAK cannot make data packages.
                        </template>
                    </div>
                    <!-- Publishing puts the package in the Data Packages list of the members of the channels -->
                    <div
                        v-if='publishOpen'
                        class='border rounded p-2 mt-2'
                    >
                        <label class='small text-secondary mb-1'>Package name</label>
                        <input
                            v-model='packageName'
                            class='form-control mb-2'
                            type='text'
                            maxlength='100'
                            aria-label='Package name'
                        >
                        <div class='small text-secondary mb-1'>
                            Channels
                        </div>
                        <TablerInlineAlert
                            v-if='channelsError'
                            severity='danger'
                            title='No channels'
                            :description='channelsError'
                        />
                        <div
                            v-else-if='channels === undefined'
                            class='small text-secondary mb-2'
                        >
                            Loading the channels…
                        </div>
                        <div
                            v-else-if='!channels.length'
                            class='small text-secondary mb-2'
                        >
                            You are not in a channel that you can publish to.
                        </div>
                        <div
                            v-else
                            class='mb-2 border rounded px-2'
                            style='max-height: 12rem; overflow-y: auto'
                        >
                            <label
                                v-for='name in channels'
                                :key='name'
                                class='form-check mb-0'
                            >
                                <input
                                    v-model='chosen'
                                    class='form-check-input'
                                    type='checkbox'
                                    :value='name'
                                >
                                <span class='form-check-label'>{{ name }}</span>
                            </label>
                        </div>
                        <button
                            type='button'
                            class='btn btn-primary w-100'
                            :disabled='busy || !chosen.length || !packageName.trim()'
                            @click='publish'
                        >
                            {{ publishing ? 'Publishing…' : `Publish to ${chosen.length} ${chosen.length === 1 ? 'channel' : 'channels'}` }}
                        </button>
                        <div class='small text-secondary mt-1'>
                            Members of the channels find it in their Data Packages. It is kept on the TAK Server.
                        </div>
                    </div>
                    <button
                        v-if='published'
                        type='button'
                        class='btn btn-link p-0 mt-1'
                        @click='router.push(`/menu/packages/${published}`)'
                    >
                        Open it in Data Packages
                    </button>
                </div>
                <div>
                    <button
                        type='button'
                        class='btn w-100'
                        :disabled='busy || !rows.length'
                        @click='csv'
                    >
                        Spreadsheet (.csv), {{ markerCount(rows.length) }}
                    </button>
                    <div class='small text-secondary mt-1'>
                        One row per marker, to open in Excel or QGIS. Victims are counted, not named.
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { exportName, exportTitle, markerCount, saveText, toCsv } from './export.ts';
import { features, packagesOf } from './host.ts';
import type { HostPackageFeature } from './host.ts';
import { hasWasp } from './state.ts';
import type { WaspRow } from './state.ts';
/** `rows` are the markers the list shows. `total` is how many the list holds, and `narrowed` says a search or filter is on */
const props = defineProps<{ api: PluginAPI; rows: WaspRow[]; total: number; narrowed: boolean }>();
const busy = ref(false);
const error = ref('');
const done = ref('');
const router = useRouter();
const canPackage = !!packagesOf(props.api);
const canPublish = typeof packagesOf(props.api)?.publish === 'function' && typeof packagesOf(props.api)?.channels === 'function';
const publishOpen = ref(false);
const publishing = ref(false);
const packageName = ref(exportName('WASP'));
/** The channels to choose from, once they have loaded */
const channels = ref<string[] | undefined>();
const channelsError = ref('');
const chosen = ref<string[]>([]);
/** The uid of the package that was published, to open it */
const published = ref('');
async function togglePublish(): Promise<void> {
    publishOpen.value = !publishOpen.value;
    if (!publishOpen.value || channels.value) return;
    channelsError.value = '';
    try {
        channels.value = await packagesOf(props.api)?.channels?.() ?? [];
    } catch (err) {
        channelsError.value = err instanceof Error ? `The channels could not be loaded: ${err.message}` : 'The channels could not be loaded';
    }
}
const ids = computed(() => new Set(props.rows.map((r) => r.id)));
function csv(): void {
    error.value = '';
    published.value = '';
    saveText(`${exportName('WASP')}.csv`, toCsv(props.rows));
    done.value = `Saved ${props.rows.length} ${props.rows.length === 1 ? 'row' : 'rows'}.`;
}
/** The markers as the app holds them, which the server turns into CoTs */
async function listed(): Promise<HostPackageFeature[]> {
    const all = await features(props.api).list({ filter: (f) => hasWasp(f) && ids.value.has(String(f.id)), missions: true });
    return all.map((f) => ({ id: String(f.id), properties: f.properties as unknown as Record<string, unknown>, geometry: f.geometry }));
}
async function publish(): Promise<void> {
    const host = packagesOf(props.api);
    if (!host?.publish || busy.value) return;
    busy.value = true;
    publishing.value = true;
    error.value = '';
    done.value = '';
    published.value = '';
    try {
        const list = await listed();
        const out = await host.publish({ name: packageName.value.trim(), channels: chosen.value, features: list });
        published.value = out.uid;
        done.value = `Published a package of ${list.length} ${list.length === 1 ? 'marker' : 'markers'} to ${chosen.value.join(', ')}.`;
        publishOpen.value = false;
    } catch (err) {
        error.value = err instanceof Error ? err.message : 'The package could not be published';
    } finally {
        busy.value = false;
        publishing.value = false;
    }
}
async function dataPackage(): Promise<void> {
    const host = packagesOf(props.api);
    if (!host) return;
    busy.value = true;
    error.value = '';
    done.value = '';
    published.value = '';
    try {
        const count = await host.download({ name: exportName('WASP'), features: await listed() });
        done.value = `Saved a package of ${count} ${count === 1 ? 'marker' : 'markers'}.`;
    } catch (err) {
        error.value = err instanceof Error ? err.message : 'The package could not be made';
    } finally {
        busy.value = false;
    }
}
</script>

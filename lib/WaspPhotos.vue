<template>
    <!-- The photos of one victim: a strip of small pictures, and the row of actions the page puts under it, which can start a photo -->
    <div v-if='compact'>
        <div
            v-if='host && shown.length'
            class='d-flex flex-wrap align-items-center gap-2 mt-2'
        >
            <button
                v-for='file of shown'
                :key='file.hash'
                type='button'
                class='wasp-photo wasp-photo-small border rounded p-0 overflow-hidden bg-transparent'
                :title='file.name'
                @click='host?.view(file)'
            >
                <img
                    v-if='isImage(file) && urls[file.hash]'
                    :src='urls[file.hash]'
                    :alt='file.name'
                    class='w-100 h-100'
                    style='object-fit: cover'
                >
                <span
                    v-else
                    class='small text-secondary px-1'
                    v-text='file.name'
                />
            </button>
        </div>
        <input
            ref='picker'
            type='file'
            accept='image/*'
            multiple
            class='d-none'
            @change='choose'
        >
        <slot
            name='actions'
            :pick='() => picker?.click()'
            :busy='busy'
            :can-add='editable'
        />
        <TablerInlineAlert
            v-if='error'
            class='w-100'
            severity='danger'
            title='Photos'
            :description='error'
        />
    </div>
    <!-- The pictures of the marker. ATAK keeps them as files on the device and CloudTAK as files on the server -->
    <div
        v-else-if='host && (shown.length || editable)'
        class='card mb-2'
    >
        <div class='card-header py-2 d-flex align-items-center'>
            <div class='card-title'>
                Photos<template v-if='shown.length'>
                    ({{ shown.length }})
                </template>
            </div>
            <button
                v-if='editable'
                type='button'
                class='btn btn-sm ms-auto'
                :disabled='busy'
                @click='picker?.click()'
            >
                {{ busy ? 'Adding…' : 'Add photo' }}
            </button>
            <input
                ref='picker'
                type='file'
                accept='image/*'
                multiple
                class='d-none'
                @change='choose'
            >
        </div>
        <div class='card-body py-2'>
            <TablerInlineAlert
                v-if='error'
                severity='danger'
                title='Photos'
                :description='error'
            />
            <div
                v-if='!mission && editable'
                class='small text-secondary mb-2'
            >
                This marker is not in a Data Sync, so only CloudTAK can open its photos.
            </div>
            <div
                v-if='!shown.length'
                class='text-secondary small'
            >
                No photos
            </div>
            <div class='d-flex flex-wrap gap-2'>
                <button
                    v-for='file of shown'
                    :key='file.hash'
                    type='button'
                    class='wasp-photo border rounded p-0 overflow-hidden bg-transparent'
                    :title='file.name'
                    @click='host?.view(file)'
                >
                    <img
                        v-if='isImage(file) && urls[file.hash]'
                        :src='urls[file.hash]'
                        :alt='file.name'
                        class='w-100 h-100'
                        style='object-fit: cover'
                    >
                    <span
                        v-else
                        class='small text-secondary px-1'
                        v-text='file.name'
                    />
                </button>
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { computed, ref, watch } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { attachmentsOf, canWrite } from './host.ts';
import type { HostAttachment } from './host.ts';
import { addAttachments } from './edit.ts';
import { scaleDown } from './photo.ts';
import { listCached, photosOf, remember, urlCached, victimPhotoName } from './photos.ts';
const props = defineProps<{
    api: PluginAPI;
    /** The marker */
    id: string;
    /** The hashes it carries */
    hashes: string[];
    /** The Data Sync it is filed in, which the photos are added to so everyone in it can fetch them */
    mission?: string;
    /** Only the photos of this victim of the marker (its uid), and a new photo is named for it */
    victim?: string;
    /** A strip of small pictures, for a row of the list of victims */
    compact?: boolean;
    /** Show the photos without a way to add one */
    readonly?: boolean;
}>();
const host = attachmentsOf(props.api);
const editable = canWrite(props.api) && !!host && !props.readonly;
const picker = ref<HTMLInputElement>();
const busy = ref(false);
const error = ref('');
/** The photos added here, shown at once and until the stored copy lists them */
const addedHere = ref<HostAttachment[]>([]);
const stored = ref<HostAttachment[]>([]);
const urls = ref<Record<string, string>>({});
const IMAGE = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const isImage = (file: HostAttachment): boolean => IMAGE.includes(file.ext.toLowerCase());
const shown = computed(() => photosOf([...stored.value, ...addedHere.value.filter((a) => !stored.value.some((s) => s.hash === a.hash))], props.victim));
async function load(): Promise<void> {
    if (!host) return;
    try {
        stored.value = await listCached(host, props.hashes);
        error.value = '';
    } catch (err) {
        error.value = err instanceof Error ? `The photos could not be loaded: ${err.message}` : 'The photos could not be loaded';
    }
    for (const file of [...stored.value, ...addedHere.value]) {
        if (urls.value[file.hash] || !isImage(file)) continue;
        try {
            urls.value = { ...urls.value, [file.hash]: await urlCached(host, file.hash) };
        } catch {
            // The tile then shows the name
        }
    }
}
watch(() => props.hashes.join(','), load, { immediate: true });
async function choose(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!host || !files.length) return;
    busy.value = true;
    error.value = '';
    try {
        const done: HostAttachment[] = [];
        for (const [i, file] of files.entries()) {
            const scaled = await scaleDown(file);
            // A photo of a victim is named for it, which is how the victim's row finds it again
            const named = props.victim ? new File([scaled], victimPhotoName(props.victim, scaled.type, Date.now(), i), { type: scaled.type }) : scaled;
            const stored = await host.upload(named, { mission: props.mission });
            remember(stored);
            done.push(stored);
        }
        // The files are stored. Listing them on the marker is what shows them, and sends them to the others
        addedHere.value = [...addedHere.value, ...done];
        await addAttachments(props.api, props.id, done.map((d) => d.hash));
        await load();
    } catch (err) {
        error.value = err instanceof Error ? err.message : 'The photo could not be added';
    } finally {
        busy.value = false;
    }
}
</script>
<style scoped>
.wasp-photo {
    width: 88px;
    height: 88px;
    cursor: pointer;
}
.wasp-photo-small {
    width: 56px;
    height: 56px;
}
</style>

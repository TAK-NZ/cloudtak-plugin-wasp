<template>
    <!--
        A menu page as the app draws its own. On a phone (a window 576 px wide or high, or less) it is a sheet that can be
        dragged down, with the close button in its header. Elsewhere it fills the menu panel under a header bar
    -->
    <TablerModal
        v-if='mobile'
        v-model:height='sheetHeight'
        size='xl'
        swipeable
        :min-height='SHEET_MIN_HEIGHT'
        @close='router.push("/")'
    >
        <div class='wasp-menu-frame wasp-report w-100 px-0 d-flex flex-column overflow-hidden'>
            <div
                class='modal-header d-flex align-items-center py-2 px-2 flex-shrink-0'
                data-modal-swipe
            >
                <TablerIconButton
                    v-if='hasBack'
                    title='Back'
                    @click='goBack'
                >
                    <IconCircleArrowLeft
                        :size='28'
                        stroke='1'
                    />
                </TablerIconButton>
                <div
                    class='flex-grow-1 d-flex flex-column px-1'
                    style='min-width: 0'
                >
                    <div
                        class='modal-title text-break'
                        v-text='name'
                    />
                </div>
                <div class='btn-list align-items-center flex-nowrap'>
                    <slot name='buttons' />
                    <TablerIconButton
                        title='Close Menu'
                        @click='router.push("/")'
                    >
                        <IconCircleX
                            :size='28'
                            stroke='1'
                        />
                    </TablerIconButton>
                </div>
            </div>
            <div
                class='d-flex flex-column overflow-x-hidden overflow-y-auto flex-grow-1 px-2'
                style='min-height: 0'
            >
                <slot />
                <div class='wasp-menu-spacer flex-shrink-0' />
            </div>
        </div>
    </TablerModal>
    <div
        v-else
        class='w-100 px-0 d-flex flex-column overflow-hidden flex-grow-1'
        style='height: 100%; max-height: 100%'
    >
        <div class='col-12 cloudtak-header flex-shrink-0 border-bottom'>
            <div class='card-header d-flex align-items-center py-2 px-0 mx-2 flex-wrap row-gap-2'>
                <div
                    class='d-flex align-items-center flex-grow-1'
                    style='min-width: 0'
                >
                    <TablerIconButton
                        v-if='hasBack'
                        title='Back'
                        @click='goBack'
                    >
                        <IconCircleArrowLeft
                            :size='32'
                            stroke='1'
                        />
                    </TablerIconButton>
                    <div
                        class='strong user-select-none text-break px-2'
                        v-text='name'
                    />
                </div>
                <div class='col-auto btn-list align-items-center wasp-menu-buttons'>
                    <slot name='buttons' />
                </div>
            </div>
        </div>
        <div
            class='d-flex flex-column overflow-x-hidden overflow-y-auto flex-grow-1 px-2'
            style='min-height: 0'
        >
            <slot />
            <div class='wasp-menu-spacer flex-shrink-0' />
        </div>
    </div>
</template>
<script lang='ts'>
import { ref } from 'vue';
const SHEET_MIN_HEIGHT = 0.5;
// Shared by every page of the plugin, so the height the user dragged to survives moving between them
const sheetHeight = ref(1);
</script>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { TablerIconButton, TablerModal } from '@tak-ps/vue-tabler';
import { IconCircleX, IconCircleArrowLeft } from '@tabler/icons-vue';
import { useMobile } from './mobile.ts';
/** `back` is true when the page says where Back goes, with the `back` event. Otherwise Back follows the history, as the app's does */
const props = defineProps<{ name: string; back?: boolean }>();
const emit = defineEmits<{ (e: 'back'): void }>();
const router = useRouter();
const hasBack = computed(() => props.back || (!!router.options.history.state.back && router.options.history.state.back !== '/'));
function goBack() {
    if (props.back) emit('back');
    else if (String(router.options.history.state.back).startsWith('/login')) void router.push('/');
    else router.back();
}
const { mobile, watchWindow } = useMobile();
let stop: (() => void) | undefined;
onMounted(() => { stop = watchWindow(); });
onBeforeUnmount(() => stop?.());
</script>

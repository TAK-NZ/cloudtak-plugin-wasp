import { onBeforeUnmount, ref } from 'vue';

/** The current time, refreshed every 30 seconds, so "11h 37m ago" keeps counting while the page is open */
export function useNow() {
    const now = ref(Date.now());
    const timer = setInterval(() => { now.value = Date.now(); }, 30_000);
    onBeforeUnmount(() => clearInterval(timer));
    return now;
}

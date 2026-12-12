import { ref } from 'vue';
/**
 * Whether the window is one the app treats as a phone: 576 px wide or high, or less. It is the app's own rule for drawing
 * its menus as sheets, so the plugin's pages follow it
 */
export const isMobile = (width: number, height: number): boolean => width <= 576 || height <= 576;
export function useMobile() {
    const mobile = ref(typeof window !== 'undefined' && isMobile(window.innerWidth, window.innerHeight));
    const update = () => { mobile.value = isMobile(window.innerWidth, window.innerHeight); };
    /** Follow the window until the returned function is called */
    function watchWindow(): () => void {
        window.addEventListener('resize', update);
        update();
        return () => window.removeEventListener('resize', update);
    }
    return { mobile, watchWindow };
}

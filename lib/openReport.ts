import type { PluginAPI } from '@tak-ps/cloudtak';
import { tabsOf } from './host.ts';
import { DETAIL_ROUTE } from './constants.ts';
/** The app has a page for a report: the page of the marker, or the plugin's own on a CloudTAK without marker tabs. The Event Board page has none */
export function hasReportPage(api: PluginAPI): boolean {
    const router = api.router;
    return (!!tabsOf(api) && router.resolve('/cot/x').matched.length > 0) || router.hasRoute(DETAIL_ROUTE);
}
/**
 * Open the page of a report. In the app that is the page of the marker, or the plugin's own page on a CloudTAK without marker
 * tabs. The Event Board page has no such pages, so there the marker opens in the app, in a new tab
 */
export function openReport(api: PluginAPI, id: string): void {
    const path = `/cot/${encodeURIComponent(id)}`;
    const router = api.router;
    if (tabsOf(api) && router.resolve(path).matched.length > 0) {
        void router.push(path);
        return;
    }
    if (router.hasRoute(DETAIL_ROUTE)) {
        void router.push({ name: DETAIL_ROUTE, params: { uid: id } });
        return;
    }
    window.open(path, '_blank', 'noopener');
}

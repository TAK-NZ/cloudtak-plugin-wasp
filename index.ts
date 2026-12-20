import type { App } from 'vue';
import { defineComponent, h, markRaw } from 'vue';
import type { RouteLocationNormalized } from 'vue-router';
import type { PluginAPI, PluginInstance, PluginStatic } from '@tak-ps/cloudtak';
import { IconHomeSearch } from '@tabler/icons-vue';
import './lib/wasp.css';
import WaspList from './lib/WaspList.vue';
import WaspDetail from './lib/WaspDetail.vue';
import WaspBar from './lib/WaspBar.vue';
import WaspTab from './lib/WaspTab.vue';
import WaspPalette from './lib/WaspPalette.vue';
import WaspSettings from './lib/WaspSettings.vue';
import { canCreate, drawToolsOf, features, radialOf, tabsOf } from './lib/host.ts';
import { hasWasp, hasWaspProps, requestedSection } from './lib/state.ts';
import { parseWasp } from './lib/parse.ts';
import { WaspMapLabels } from './lib/map-labels.ts';
import { useMapLabels } from './lib/settings.ts';
import { isUnsupported } from './lib/schema.ts';
import { BAR_KEY, COT_ROUTE, DETAIL_ROUTE, DRAW_TOOL_KEY, LIST_ROUTE, MENU_KEY, PALETTE_ROUTE, PLACE_KEY, RADIAL_KEY, SETTINGS_ROUTE, TAB_KEY } from './lib/constants.ts';
import { useHostTime } from './lib/hostTime.ts';
import { addEventParts } from './lib/eventParts.ts';
import { appReader } from './lib/reader.ts';
import { apiReports } from './lib/shared.ts';
import { listenForOpens } from './lib/map-link.ts';
import { openReport } from './lib/openReport.ts';

/** The house with a magnifier of Tabler's `home-search`, the same idea as ATAK's WASP button. Paths for a 24x24 canvas */
const RADIAL_ICON = [
    'M21 12l-9 -9l-9 9h2v7a2 2 0 0 0 2 2h4.7',
    'M9 21v-6a2 2 0 0 1 2 -2h2',
    'M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    'M20.2 20.2l1.8 1.8',
].map((d) => `<path d='${d}' />`).join('');
/** The same house and magnifier with a plus: a new WASP marker at the place that was pressed */
const PLACE_ICON = [
    'M21 12l-9 -9l-9 9h2v7a2 2 0 0 0 2 2h4.7',
    'M9 21v-6a2 2 0 0 1 2 -2h2',
    'M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    'M20.2 20.2l1.8 1.8',
    'M17 5h4',
    'M19 3v4',
].map((d) => `<path d='${d}' />`).join('');
/** Only a structure is searched */
function isStructure(properties: Record<string, unknown>): boolean {
    const result = parseWasp(properties);
    return !!result && !isUnsupported(result) && result.kind === 'structure';
}
class WaspPlugin implements PluginInstance {
    api: PluginAPI;
    private unwatch?: () => void;
    private selection?: { unsubscribe(): void };
    private barShown = false;
    private labels?: WaspMapLabels;
    private undoEventParts?: () => void;
    private stopListening?: () => void;

    constructor(api: PluginAPI) {
        this.api = api;

        this.addRoutes();
    }
    // The host keeps a route once it is added and ignores a second add of the same name. A reloaded bundle would then be
    // served by the components of the old one, so the routes are removed in disable() and added again in enable()
    private addRoutes(): void {
        this.api.routes.add({
            path: '/menu/wasp',
            name: LIST_ROUTE,
            component: { render: () => h(WaspList, { api: this.api }) },
        }, 'home-menu');

        // The palette of markers to place. The path is more specific than the one of a report, so it is matched first
        this.api.routes.add({
            path: '/menu/wasp/new',
            name: PALETTE_ROUTE,
            component: { render: () => h(WaspPalette, { api: this.api }) },
        }, 'home-menu');
        this.api.routes.add({
            path: '/menu/wasp/settings',
            name: SETTINGS_ROUTE,
            component: { render: () => h(WaspSettings, { api: this.api }) },
        }, 'home-menu');
        this.api.routes.add({
            path: '/menu/wasp/:uid',
            name: DETAIL_ROUTE,
            component: { render: () => h(WaspDetail, { api: this.api }) },
        }, 'home-menu');
    }
    async enable(): Promise<void> {
        this.addRoutes();
        this.api.menu.add({
            key: MENU_KEY,
            label: 'WASP Reports',
            route: LIST_ROUTE,
            tooltip: 'WASP Reports',
            description: 'Wide Area Search damage, victims and hazards',
            icon: IconHomeSearch,
        });

        // A tool in the Drawing Tools list that opens the palette, where the host can place and file a marker
        if (canCreate(this.api)) {
            drawToolsOf(this.api)?.add({
                key: DRAW_TOOL_KEY,
                label: 'WASP Marker',
                icon: IconHomeSearch,
                action: () => { void this.api.router.push({ name: PALETTE_ROUTE }); },
            });
        }
        // The counts of victims and requests under the callsign of each marker, as ATAK draws them
        this.labels = new WaspMapLabels(this.api, useMapLabels());
        void this.labels.start();
        // The WASP tab on the page of an Event and the row on its card. A CloudTAK without them leaves the plugin as it was
        try {
            this.undoEventParts = addEventParts(this.api, appReader(this.api, apiReports));
        } catch (err) {
            console.warn('[wasp] This CloudTAK cannot add a part of the Event page', err);
        }
        // The Event Board page opens a report in this tab, when it is the map tab that is open, instead of in a new one
        this.stopListening = listenForOpens((uid) => openReport(this.api, uid));
        const tabs = tabsOf(this.api);
        // A button on the menu of a place on the map (a long press or a right click), next to the one that makes a marker
        if (canCreate(this.api)) {
            radialOf(this.api)?.addPlace?.({
                key: PLACE_KEY,
                label: 'New WASP marker',
                icon: PLACE_ICON,
                onClick: ({ lngLat }) => { void this.api.router.push({ name: PALETTE_ROUTE, query: { at: `${lngLat[0]},${lngLat[1]}` } }); },
            });
        }
        // A button on the radial menu of a structure, like ATAK's, which opens its search. The label stays one short word: the ring draws it on one line inside the wedge, where "WASP search" ran over the edge
        radialOf(this.api)?.add({
            key: RADIAL_KEY,
            label: 'WASP',
            icon: RADIAL_ICON,
            match: (feature) => hasWaspProps(feature.properties) && isStructure(feature.properties),
            onClick: (feature) => {
                requestedSection.value = { id: feature.id, section: 'search' };
                if (tabs) void this.api.router.push(`/cot/${encodeURIComponent(feature.id)}/${TAB_KEY}`);
                else void this.api.router.push({ name: DETAIL_ROUTE, params: { uid: feature.id } });
            },
        });
        if (tabs) {
            // A tab on the page of every WASP marker, in front of Details and open by default. The page is reached from the
            // radial menu, a list, a search and a link, and the tab is on all of them
            const api = this.api;
            tabs.add({
                key: TAB_KEY,
                label: 'WASP',
                icon: IconHomeSearch,
                position: 'first',
                default: true,
                match: (feature) => hasWaspProps(feature.properties),
                component: defineComponent({
                    props: { feature: { type: Object, required: true } },
                    setup: (props) => () => h(WaspTab, { api, feature: props.feature as { id: string; properties: Record<string, unknown> } }),
                }),
            });
        } else {
            // A host without tabs: offer a button to the plugin's own page while a WASP marker's page is open
            this.unwatch = this.api.router.afterEach((to) => this.follow(to));
            this.follow(this.api.router.currentRoute.value);
        }
    }

    async disable(): Promise<void> {
        this.labels?.stop();
        this.labels = undefined;
        this.undoEventParts?.();
        this.undoEventParts = undefined;
        this.stopListening?.();
        this.stopListening = undefined;
        tabsOf(this.api)?.remove(TAB_KEY);
        radialOf(this.api)?.remove(RADIAL_KEY);
        radialOf(this.api)?.removePlace?.(PLACE_KEY);
        drawToolsOf(this.api)?.remove(DRAW_TOOL_KEY);
        this.unwatch?.();
        this.unwatch = undefined;
        this.selection?.unsubscribe();
        this.selection = undefined;
        this.setBar(false);
        this.api.menu.remove(MENU_KEY);
        for (const name of [LIST_ROUTE, PALETTE_ROUTE, SETTINGS_ROUTE, DETAIL_ROUTE]) {
            if (this.api.router.hasRoute(name)) this.api.router.removeRoute(name);
        }
    }

    private follow(to: RouteLocationNormalized): void {
        this.selection?.unsubscribe();
        this.selection = undefined;

        if (to.name !== COT_ROUTE) {
            this.setBar(false);
            return;
        }

        this.selection = features(this.api).streamOne(String(to.params.uid), { missions: true }).subscribe({
            next: (feature) => this.setBar(!!feature && hasWasp(feature)),
            error: () => this.setBar(false),
        });
    }

    private setBar(show: boolean): void {
        if (show === this.barShown) return;
        this.barShown = show;

        if (show) this.api.bottomBar.add({ key: BAR_KEY, component: markRaw({ render: () => h(WaspBar) }) });
        else this.api.bottomBar.remove(BAR_KEY);
    }
}

const plugin: PluginStatic = {
    async install(_app: App, api: PluginAPI): Promise<PluginInstance> {
        useHostTime(api);
        return new WaspPlugin(api);
    },
};

export default plugin;

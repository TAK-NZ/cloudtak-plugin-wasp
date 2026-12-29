import type { PluginAPI } from '@tak-ps/cloudtak';
import { isMobile } from './mobile.ts';

export const SOURCE = 'wasp-placing';
export const RING = 'wasp-placing-ring';
export const DOT = 'wasp-placing-dot';
export const ICON = 'wasp-placing-icon';

/** The pieces of a map that the preview uses. The real map has more */
export interface PreviewMap {
    getSource(id: string): { setData(data: unknown): void } | undefined;
    addSource(id: string, source: unknown): unknown;
    removeSource(id: string): unknown;
    getStyle(): unknown;
    getLayer(id: string): unknown;
    addLayer(layer: unknown): unknown;
    removeLayer(id: string): unknown;
    on(type: string, listener: () => void): unknown;
    off(type: string, listener: () => void): unknown;
    project?(lngLat: [number, number]): { x: number; y: number };
    panBy?(offset: [number, number], options?: { duration?: number }): unknown;
    getContainer?(): { clientHeight: number };
}

/** What is drawn where the user tapped: a ring and, once a kind is chosen, a faded copy of its icon */
export function previewData(at: [number, number], icon?: string) {
    return {
        type: 'FeatureCollection' as const,
        features: [{
            type: 'Feature' as const,
            properties: icon ? { icon } : {},
            geometry: { type: 'Point' as const, coordinates: at },
        }],
    };
}

/**
 * Where the map has to move for a point to be in the part of it a phone's sheet leaves free, which is the upper half. Nothing
 * when it is there already. The sheet covers the lower part of the map and its height is the user's to drag, so only the
 * upper half is counted on
 */
export function panToFree(y: number, mapHeight: number): number {
    const limit = mapHeight * 0.45;
    if (y <= limit) return 0;
    return y - mapHeight * 0.25;
}

/**
 * A temporary mark on the map at a place the user tapped, until the marker made there is placed or given up. It is a layer of
 * the plugin's own and not a feature: nothing is saved or sent, and it cannot outlast the page that shows it. A ring
 * and a dot at first, and a faded copy of the chosen marker's icon in the ring once there is one
 */
export class WaspPlacementPreview {
    private at?: [number, number];
    private icon?: string;
    constructor(private api: PluginAPI, private map: () => PreviewMap | undefined = () => this.api.map as unknown as PreviewMap) {}

    /** Show the mark at a place, with the icon of the marker chosen for it if there is one */
    show(at: [number, number], icon?: string): void {
        const first = !this.at;
        this.at = at;
        this.icon = icon;
        const map = this.map();
        if (!map) return;
        if (first) map.on('styledata', this.restore);
        this.apply(map);
        if (first) this.reveal(map, at);
    }

    /** Take the mark off the map */
    clear(): void {
        const map = this.map();
        this.at = undefined;
        this.icon = undefined;
        if (!map) return;
        map.off('styledata', this.restore);
        for (const id of [ICON, DOT, RING]) if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(SOURCE)) map.removeSource(SOURCE);
    }

    /** A new basemap rebuilds the style and takes the layers with it */
    private restore = (): void => {
        const map = this.map();
        if (this.at && map && !map.getSource(SOURCE)) this.apply(map);
    };

    /** On a phone the sheet covers the lower part of the map, so a place there is moved up into view */
    private reveal(map: PreviewMap, at: [number, number]): void {
        if (typeof window === 'undefined' || !isMobile(window.innerWidth, window.innerHeight)) return;
        if (!map.project || !map.panBy || !map.getContainer) return;
        const y = map.project(at).y;
        const by = panToFree(y, map.getContainer().clientHeight);
        if (by !== 0) map.panBy([0, by], { duration: 300 });
    }

    private apply(map: PreviewMap): void {
        if (!this.at) return;
        const data = previewData(this.at, this.icon);
        const source = map.getSource(SOURCE);
        if (source) {
            source.setData(data);
            return;
        }
        // No style while the WebGL context is lost or a style is loading, and 'styledata' brings us back. Adding
        // anyway makes MapLibre create an empty style, which loses the basemap and runs this again inside itself
        if (!map.getStyle()) return;
        map.addSource(SOURCE, { type: 'geojson', data });
        // The ring is the same size at every zoom, a little larger than the icon it will hold
        map.addLayer({
            id: RING,
            type: 'circle',
            source: SOURCE,
            paint: {
                'circle-radius': 26,
                'circle-color': '#4299e1',
                'circle-opacity': 0.15,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 3,
                'circle-stroke-opacity': 0.9,
            },
        });
        // A dot marks the place until there is an icon to mark it
        map.addLayer({
            id: DOT,
            type: 'circle',
            source: SOURCE,
            filter: ['!', ['has', 'icon']],
            paint: { 'circle-radius': 5, 'circle-color': '#4299e1', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
        });
        // The size and halo of the app's own markers, faded so it reads as not placed yet. The app supplies the image the
        // first time the map asks for it, as for any marker
        map.addLayer({
            id: ICON,
            type: 'symbol',
            source: SOURCE,
            filter: ['has', 'icon'],
            paint: { 'icon-opacity': 0.6, 'icon-halo-color': '#ffffff', 'icon-halo-width': 4 },
            layout: {
                'icon-image': ['get', 'icon'],
                'icon-size': ['interpolate', ['linear'], ['zoom'], 4, 0.8, 8, 1, 18, 1.2],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-anchor': 'center',
            },
        });
    }
}

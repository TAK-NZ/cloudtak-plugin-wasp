import type { PluginAPI } from '@tak-ps/cloudtak';
import type { Ref } from 'vue';
import { watch } from 'vue';
import { features } from './host.ts';
import { hasWasp, toRow } from './state.ts';
import type { WaspObject } from './schema.ts';
/**
 * The counts ATAK writes under the callsign of a WASP marker: `PV:3 CV:2 Req:1` for three potential and two confirmed
 * victims and one open request. Victims show only on an object that holds them, and the requests are the object's own, as in
 * ATAK. Fatalities are left out, as ATAK leaves them out unless its fatalities filter is on
 */
export function labelText(wasp: WaspObject): string {
    const parts: string[] = [];
    if (wasp.counts) {
        if (wasp.counts.potentialVictims > 0) parts.push(`PV:${wasp.counts.potentialVictims}`);
        if (wasp.counts.confirmedVictims > 0) parts.push(`CV:${wasp.counts.confirmedVictims}`);
    }
    const open = wasp.requests.filter((r) => !r.resolved).length;
    if (open > 0) parts.push(`Req:${open}`);
    return parts.join(' ');
}
type Point = { type: 'Feature'; properties: { text: string }; geometry: { type: 'Point'; coordinates: [number, number] } };
export interface LabelCollection {
    type: 'FeatureCollection';
    features: Point[];
}
/** One point of text for each object that has something to say, at the object's own position */
export function labelCollection(rows: ReturnType<typeof toRow>[]): LabelCollection {
    const out: Point[] = [];
    for (const row of rows) {
        if (!row || !('wasp' in row) || !row.coordinates) continue;
        const text = labelText(row.wasp);
        if (text) out.push({ type: 'Feature', properties: { text }, geometry: { type: 'Point', coordinates: row.coordinates } });
    }
    return { type: 'FeatureCollection', features: out };
}
/** The pieces of a map that the labels use. The real map has more */
interface MapLike {
    getSource(id: string): { setData(data: unknown): void } | undefined;
    addSource(id: string, source: unknown): unknown;
    removeSource(id: string): unknown;
    getStyle(): unknown;
    getLayer(id: string): unknown;
    addLayer(layer: unknown): unknown;
    removeLayer(id: string): unknown;
    on(type: string, listener: () => void): unknown;
    off(type: string, listener: () => void): unknown;
}
export const SOURCE = 'wasp-labels';
export const LAYER = 'wasp-labels-text';
/** How the app sizes the callsign of a marker, from the user's Display Text setting */
const TEXT_SIZE: Record<string, number> = { Small: 4, Large: 16 };
/**
 * Draws the counts under the callsign of every WASP marker on the map, in a layer of the plugin's own. The text is the size of
 * the app's callsign text and one line below it, so it reads as part of the marker
 */
export class WaspMapLabels {
    private sub?: { unsubscribe(): void };
    private stopWatching?: () => void;
    private data: LabelCollection = { type: 'FeatureCollection', features: [] };
    private size = 8;
    private offset = 3.3;
    private running = false;
    constructor(private api: PluginAPI, private enabled: Ref<boolean>, private map: () => MapLike | undefined = () => api.map as unknown as MapLike) {}
    async start(): Promise<void> {
        if (this.running) return;
        this.running = true;
        await this.readStyle();
        this.stopWatching = watch(this.enabled, () => this.apply(), { immediate: false });
        this.sub = features(this.api).stream({ filter: hasWasp, missions: true }).subscribe({
            next: (list) => {
                this.data = labelCollection(list.map((f) => toRow(f)));
                this.apply();
            },
            error: () => undefined,
        });
        // A new basemap rebuilds the style and takes the layer with it
        this.map()?.on('styledata', this.restore);
    }
    stop(): void {
        if (!this.running) return;
        this.running = false;
        this.sub?.unsubscribe();
        this.sub = undefined;
        this.stopWatching?.();
        this.stopWatching = undefined;
        this.map()?.off('styledata', this.restore);
        this.remove();
    }
    /** The size of the callsign text and where the app puts it, so ours goes below it */
    private async readStyle(): Promise<void> {
        try {
            const text = await this.api.profile.get('display_text' as never) as string | undefined;
            const rotation = await this.api.profile.get('display_icon_rotation' as never) as boolean | undefined;
            this.size = TEXT_SIZE[text ?? ''] ?? 8;
            // The app's callsign sits 2 lines down, 2.5 when the icons do not rotate. The counts are one line below that
            this.offset = (rotation === false ? 2.5 : 2) + 1.3;
        } catch {
            // The defaults
        }
    }
    private restore = (): void => {
        if (this.running && this.enabled.value && !this.map()?.getSource(SOURCE)) this.apply();
    };
    private remove(): void {
        const map = this.map();
        if (!map) return;
        if (map.getLayer(LAYER)) map.removeLayer(LAYER);
        if (map.getSource(SOURCE)) map.removeSource(SOURCE);
    }
    private apply(): void {
        const map = this.map();
        if (!map || !this.running) return;
        if (!this.enabled.value) {
            this.remove();
            return;
        }
        const source = map.getSource(SOURCE);
        if (source) {
            source.setData(this.data);
            return;
        }
        // No style while the WebGL context is lost or a style is loading, and 'styledata' brings us back. Adding
        // anyway makes MapLibre create an empty style, which loses the basemap and runs this again inside itself
        if (!map.getStyle()) return;
        map.addSource(SOURCE, { type: 'geojson', data: this.data });
        map.addLayer({
            id: LAYER,
            type: 'symbol',
            source: SOURCE,
            minzoom: 7,
            layout: {
                'text-field': ['get', 'text'],
                'text-font': ['Open Sans Bold'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 8, this.size, 15, this.size + 7],
                'text-offset': [0, this.offset],
                'text-allow-overlap': true,
                'text-ignore-placement': true,
            },
            paint: { 'text-color': '#ffffff', 'text-halo-color': '#000000', 'text-halo-width': 2 },
        });
    }
}

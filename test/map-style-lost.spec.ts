import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { LAYER, SOURCE, WaspMapLabels } from '../lib/map-labels.ts';
import { WaspPlacementPreview } from '../lib/map-preview.ts';

vi.mock('../lib/host.ts', () => ({
    features: () => ({ stream: () => ({ subscribe: () => ({ unsubscribe: () => undefined }) }) }),
}));

/**
 * A map which does what MapLibre does around a lost WebGL context: it has no style, and addSource then makes an empty one,
 * which fires 'styledata' before the source is added and throws away the style saved to rebuild the map from
 */
function fakeMap() {
    const listeners = new Set<() => void>();
    const fire = () => { for (const fn of [...listeners]) fn(); };
    type Style = { sources: Set<string>; layers: Set<string> };
    let style = { sources: new Set<string>(), layers: new Set(['basemap']) } as Style | undefined;
    let saved: Style | undefined;
    const map = {
        getStyle: () => style,
        getSource: (id: string) => style?.sources.has(id) ? { setData: () => undefined } : undefined,
        addSource: (id: string) => {
            if (!style) {
                style = { sources: new Set(), layers: new Set() };
                saved = undefined;
                fire();
            }
            if (style.sources.has(id)) throw new Error(`Source "${id}" already exists.`);
            style.sources.add(id);
        },
        removeSource: (id: string) => style?.sources.delete(id),
        getLayer: (id: string) => style?.layers.has(id) ? {} : undefined,
        addLayer: (layer: { id: string }) => { style?.layers.add(layer.id); },
        removeLayer: (id: string) => style?.layers.delete(id),
        on: (_: string, fn: () => void) => { listeners.add(fn); },
        off: (_: string, fn: () => void) => { listeners.delete(fn); },
        lose() { saved = style; style = undefined; },
        restore() { style = saved ?? { sources: new Set<string>(), layers: new Set<string>() }; fire(); },
    };
    return map;
}

const api = { profile: { get: async () => undefined } } as unknown as PluginAPI;

describe('a map which has lost its WebGL context', () => {
    it('is as hostile as MapLibre: adding a source then fails and the saved style is gone', () => {
        const map = fakeMap();
        map.on('styledata', () => { if (!map.getSource('x')) map.addSource('x'); });
        map.lose();
        expect(() => map.addSource('x')).toThrow('already exists');
        map.restore();
        expect(map.getLayer('basemap')).toBeUndefined();
    });

    it('gets no labels added until it has a style again', async () => {
        const map = fakeMap();
        const enabled = ref(false);
        const labels = new WaspMapLabels(api, enabled, () => map);
        await labels.start();
        map.lose();
        enabled.value = true;
        await Promise.resolve();
        await Promise.resolve();
        expect(map.getStyle()).toBeUndefined();

        map.restore();
        expect(map.getLayer('basemap')).toBeDefined();
        expect(map.getSource(SOURCE)).toBeDefined();
        expect(map.getLayer(LAYER)).toBeDefined();
        labels.stop();
    });

    it('gets no preview mark added until it has a style again', () => {
        const map = fakeMap();
        const preview = new WaspPlacementPreview(api, () => map);
        map.lose();
        preview.show([174.7, -41.3]);
        expect(map.getStyle()).toBeUndefined();

        map.restore();
        expect(map.getLayer('basemap')).toBeDefined();
        expect(map.getStyle()?.sources.size).toBe(1);
        preview.clear();
    });
});

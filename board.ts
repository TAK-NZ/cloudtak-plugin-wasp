import type { App } from 'vue';
import type { PluginAPI, PluginInstance } from '@tak-ps/cloudtak';
import './lib/wasp.css';
import { addEventParts } from './lib/eventParts.ts';
import { useHostTime } from './lib/hostTime.ts';
import { boardReader } from './lib/reader.ts';
import { apiReports } from './lib/shared.ts';
/**
 * The part of the plugin that runs on the Event Board page, which has no map and no menu: the WASP tab of an Event and the row
 * on its card. The reports are read over the API, because the page has no local features
 */
export default class WaspBoardPlugin implements PluginInstance {
    api: PluginAPI;
    private undo: Array<() => void> = [];
    constructor(api: PluginAPI) {
        this.api = api;
    }
    static async install(app: App, api: PluginAPI): Promise<PluginInstance> {
        void app;
        useHostTime(api);
        return new WaspBoardPlugin(api);
    }
    async enable(): Promise<void> {
        try {
            this.undo.push(addEventParts(this.api, boardReader(apiReports)));
        } catch (err) {
            console.warn('[wasp] This CloudTAK cannot add a part of the Event Board', err);
        }
    }
    async disable(): Promise<void> {
        for (const undo of this.undo.splice(0)) undo();
    }
}

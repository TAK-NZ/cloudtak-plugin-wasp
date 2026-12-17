import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_MS, CONFIRM_MS, listenForOpens, openOnMap, pathOf } from '../lib/map-link.ts';
import type { Env, MapEnv } from '../lib/map-link.ts';
type Listener = (event: Event) => void;
/** A BroadcastChannel that reaches every other channel of the bus at once, as the browser does between tabs */
function bus() {
    const all = new Set<{ listeners: Set<Listener> }>();
    const make = () => {
        const mine = { listeners: new Set<Listener>() };
        all.add(mine);
        return {
            postMessage: (data: unknown) => { for (const other of all) if (other !== mine) for (const l of other.listeners) l({ data } as MessageEvent); },
            close: () => { all.delete(mine); },
            addEventListener: (_: string, l: Listener) => { mine.listeners.add(l); },
            removeEventListener: (_: string, l: Listener) => { mine.listeners.delete(l); },
        };
    };
    return make as unknown as () => ReturnType<typeof make> & BroadcastChannel;
}
function setup() {
    const make = bus();
    const openTab = vi.fn();
    const board: Env = { channel: make, openTab, wait: (ms) => new Promise((r) => setTimeout(r, ms)) };
    const tab = (over: { active?: number; visible?: boolean } = {}) => {
        const open = vi.fn<(uid: string) => void>();
        const notify = vi.fn();
        const env: MapEnv = { channel: make, now: () => over.active ?? 1000, visible: () => over.visible ?? true, notify };
        const stop = listenForOpens(open, env);
        return { open, notify, stop };
    };
    return { board, openTab, tab, make };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
async function run(promise: Promise<'reused' | 'opened'>) {
    await vi.advanceTimersByTimeAsync(ANSWER_MS + CONFIRM_MS + 10);
    return promise;
}
describe('openOnMap', () => {
    it('opens a new tab when no map tab is open', async () => {
        const { board, openTab } = setup();
        expect(await run(openOnMap('u 1', board))).toBe('opened');
        expect(openTab).toHaveBeenCalledWith('/cot/u%201');
    });
    it('has a map tab that is open go to the report, and opens nothing new', async () => {
        const { board, openTab, tab } = setup();
        const a = tab();
        expect(await run(openOnMap('u1', board))).toBe('reused');
        expect(a.open).toHaveBeenCalledWith('u1');
        expect(a.notify).toHaveBeenCalledTimes(1);
        expect(openTab).not.toHaveBeenCalled();
    });
    it('uses the map tab that was used last when several are open', async () => {
        const { board, tab } = setup();
        const old = tab({ active: 1000 });
        const recent = tab({ active: 5000 });
        expect(await run(openOnMap('u1', board))).toBe('reused');
        expect(recent.open).toHaveBeenCalledWith('u1');
        expect(old.open).not.toHaveBeenCalled();
    });
    it('prefers a tab that is on screen to one that was used more recently but is hidden', async () => {
        const { board, tab } = setup();
        const shown = tab({ active: 1000, visible: true });
        const hidden = tab({ active: 9000, visible: false });
        expect(await run(openOnMap('u1', board))).toBe('reused');
        expect(shown.open).toHaveBeenCalled();
        expect(hidden.open).not.toHaveBeenCalled();
    });
    it('opens a new tab when the map tab that answered does not take the report', async () => {
        const { board, openTab, make } = setup();
        // A tab that answers the question and then does nothing, as a page that is stuck would
        const stuck = make();
        stuck.addEventListener('message', (e) => {
            const m = (e as MessageEvent).data as { type: string; ask: string };
            if (m.type === 'ping') stuck.postMessage({ type: 'pong', ask: m.ask, tab: 'stuck', active: 1, visible: true });
        });
        expect(await run(openOnMap('u1', board))).toBe('opened');
        expect(openTab).toHaveBeenCalledWith('/cot/u1');
    });
    it('opens a new tab in a browser that has no BroadcastChannel', async () => {
        const { board, openTab } = setup();
        expect(await run(openOnMap('u1', { ...board, channel: () => undefined }))).toBe('opened');
        expect(openTab).toHaveBeenCalledTimes(1);
    });
    it('waits for the answers for a short time only', async () => {
        const { board, openTab } = setup();
        const done = vi.fn();
        void openOnMap('u1', board).then(done);
        await vi.advanceTimersByTimeAsync(ANSWER_MS - 1);
        expect(done).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(5);
        expect(done).toHaveBeenCalledWith('opened');
        expect(openTab).toHaveBeenCalledTimes(1);
    });
});
describe('listenForOpens', () => {
    it('does nothing for a report asked of another tab', async () => {
        const { tab, make } = setup();
        const a = tab();
        const other = make();
        other.postMessage({ type: 'open', ask: 'x', tab: 'someone-else', uid: 'u1' });
        expect(a.open).not.toHaveBeenCalled();
    });
    it('ignores a message that is not one of its own', () => {
        const { tab, make } = setup();
        const a = tab();
        const other = make();
        for (const junk of [null, 'x', 5, {}, { type: 'open' }, { type: 'open', tab: 'x', uid: '' }]) other.postMessage(junk);
        expect(a.open).not.toHaveBeenCalled();
    });
    it('stops answering when it is stopped', async () => {
        const { board, openTab, tab } = setup();
        const a = tab();
        a.stop();
        expect(await run(openOnMap('u1', board))).toBe('opened');
        expect(a.open).not.toHaveBeenCalled();
        expect(openTab).toHaveBeenCalledTimes(1);
    });
    it('does not listen in a browser that has no BroadcastChannel', () => {
        const stop = listenForOpens(vi.fn(), { channel: () => undefined, now: () => 0, visible: () => true, notify: vi.fn() });
        expect(() => stop()).not.toThrow();
    });
});
describe('pathOf', () => {
    it('is the page of the marker, with the ID made safe', () => {
        expect(pathOf('a/b c')).toBe('/cot/a%2Fb%20c');
    });
});

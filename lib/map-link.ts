/**
 * Opening a report on the map from the Event Board page, in a map tab that is already open.
 *
 * The board page and the map are the same origin, so they can talk over a `BroadcastChannel`. The board asks whether a map tab is
 * open, the tabs that are answer, the board tells the one that was used last to open the report, and that tab goes to the page of
 * the marker without reloading. A browser does not let a page bring another tab to the front, so the board says where the report
 * was opened and the tab that took it flashes its title while it is in the background. When no tab answers, or the one that was
 * asked does not confirm, the report opens in a new tab as it did before.
 *
 * The messages are small, carry a report ID and nothing else, and are only acted on for the tab they are addressed to.
 */
export const CHANNEL = 'cloudtak-plugin-wasp-open';
/** How long the board waits for the map tabs to answer, and for the chosen one to confirm. Short, as a new tab can only be opened while the click is fresh */
export const ANSWER_MS = 300;
export const CONFIRM_MS = 800;
type Ping = { type: 'ping'; ask: string };
type Pong = { type: 'pong'; ask: string; tab: string; active: number; visible: boolean };
type Open = { type: 'open'; ask: string; tab: string; uid: string };
type Opened = { type: 'opened'; ask: string; tab: string };
type Message = Ping | Pong | Open | Opened;
/** What is needed of the browser, so it can be replaced in a test */
export interface Env {
    channel(): Pick<BroadcastChannel, 'postMessage' | 'close' | 'addEventListener' | 'removeEventListener'> | undefined;
    /** Opens the page of the marker in a new tab */
    openTab(path: string): void;
    wait(ms: number): Promise<void>;
}
const browser: Env = {
    channel: () => (typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(CHANNEL)),
    openTab: (path) => { window.open(path, '_blank', 'noopener'); },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
const newId = (): string => Math.random().toString(36).slice(2) + Date.now().toString(36);
/** The page of a marker in the app */
export const pathOf = (uid: string): string => `/cot/${encodeURIComponent(uid)}`;
/**
 * Open a report on the map. Returns `reused` when a map tab that was already open took it, and `opened` when it is in a new tab
 */
export async function openOnMap(uid: string, env: Env = browser): Promise<'reused' | 'opened'> {
    const channel = env.channel();
    if (!channel) {
        env.openTab(pathOf(uid));
        return 'opened';
    }
    const ask = newId();
    const pongs: Pong[] = [];
    let confirmed = false;
    const listener = (event: Event): void => {
        const m = (event as MessageEvent<Message>).data;
        if (!m || m.ask !== ask) return;
        if (m.type === 'pong') pongs.push(m);
        if (m.type === 'opened') confirmed = true;
    };
    channel.addEventListener('message', listener);
    try {
        channel.postMessage({ type: 'ping', ask } satisfies Ping);
        await env.wait(ANSWER_MS);
        // The tab that was used last, and one that is on screen before one that is not
        const best = [...pongs].sort((a, b) => Number(b.visible) - Number(a.visible) || b.active - a.active)[0];
        if (best) {
            channel.postMessage({ type: 'open', ask, tab: best.tab, uid } satisfies Open);
            await env.wait(CONFIRM_MS);
            if (confirmed) return 'reused';
        }
    } finally {
        channel.removeEventListener('message', listener);
        channel.close();
    }
    env.openTab(pathOf(uid));
    return 'opened';
}
/** What the map tab needs of the page, so it can be replaced in a test */
export interface MapEnv {
    channel(): Pick<BroadcastChannel, 'postMessage' | 'close' | 'addEventListener' | 'removeEventListener'> | undefined;
    now(): number;
    visible(): boolean;
    /** Marks the tab, so the person sees which one took the report: the title flashes while the tab is in the background */
    notify(): void;
}
const page: MapEnv = {
    channel: browser.channel,
    now: () => Date.now(),
    visible: () => document.visibilityState === 'visible',
    notify: () => {
        if (document.visibilityState === 'visible') return;
        const title = document.title.replace(/^\u25CF /, '');
        document.title = `\u25CF ${title}`;
        const restore = (): void => {
            if (document.visibilityState !== 'visible') return;
            document.title = title;
            document.removeEventListener('visibilitychange', restore);
        };
        document.addEventListener('visibilitychange', restore);
    },
};
/**
 * In the map tab: answer the board and open the report it asks for. `open` goes to the page of the marker. Returns what stops it
 */
export function listenForOpens(open: (uid: string) => void, env: MapEnv = page): () => void {
    const channel = env.channel();
    if (!channel) return () => undefined;
    const tab = newId();
    let active = env.now();
    // The tab that was used last answers first, which is the one the person is working in
    const touch = (): void => { active = env.now(); };
    const events = ['focus', 'pointerdown', 'keydown', 'visibilitychange'] as const;
    if (typeof window !== 'undefined') for (const e of events) window.addEventListener(e, touch, { passive: true });
    const listener = (event: Event): void => {
        const m = (event as MessageEvent<Message>).data;
        if (!m || typeof m !== 'object') return;
        if (m.type === 'ping') {
            channel.postMessage({ type: 'pong', ask: m.ask, tab, active, visible: env.visible() } satisfies Pong);
        } else if (m.type === 'open' && m.tab === tab && typeof m.uid === 'string' && m.uid) {
            open(m.uid);
            env.notify();
            channel.postMessage({ type: 'opened', ask: m.ask, tab } satisfies Opened);
        }
    };
    channel.addEventListener('message', listener);
    return () => {
        channel.removeEventListener('message', listener);
        channel.close();
        if (typeof window !== 'undefined') for (const e of events) window.removeEventListener(e, touch);
    };
}

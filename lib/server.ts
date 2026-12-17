// The module that reads the CloudTAK server from the Event Board page, which has no map and no local feature store. Like
// the other modules of the plugin that import CloudTAK app internals, it is built into the CloudTAK bundle (AGPL combined work).
import { getRuntimeToken, serverUrl } from '../../../src/std.ts';
/** The server and the session of the user */
export interface ServerHost {
    origin(): string;
    token(): Promise<string | undefined> | string | undefined;
    fetch(input: string, init?: RequestInit): Promise<Response>;
}
export const server: ServerHost = {
    origin: () => String(serverUrl).replace(/\/+$/, ''),
    token: () => getRuntimeToken(),
    fetch: (input, init) => fetch(input, init),
};

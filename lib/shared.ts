import { ApiReports } from './reader.ts';
import { server } from './server.ts';
/** The reads of the server that every part of the plugin on this page shares, so a Data Sync of several Events is read once */
export const apiReports = new ApiReports(server);

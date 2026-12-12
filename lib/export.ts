import { KIND_LABELS, damageOf, typeLabel } from './labels.ts';
import { latestSearch } from './search.ts';
import { openRequests } from './filters.ts';
import type { WaspRow } from './state.ts';
type Cell = string | number | undefined;
const iso = (date: Date | undefined): string => (date && !Number.isNaN(date.getTime()) ? date.toISOString() : '');
/**
 * One row per object. Victims are counted and not listed: a name, a barcode or a medical detail does not belong in a
 * spreadsheet that gets passed around. The data package has the whole object
 */
const COLUMNS: { title: string; value: (row: WaspRow) => Cell }[] = [
    { title: 'Callsign', value: (r) => r.callsign },
    { title: 'Kind', value: (r) => KIND_LABELS[r.wasp.kind] },
    { title: 'Type', value: (r) => typeLabel(r.wasp) },
    { title: 'Damage level', value: (r) => (r.wasp.fields.damageLevel ? damageOf(r.wasp.fields.damageLevel).label : '') },
    { title: 'Latitude', value: (r) => r.coordinates?.[1] },
    { title: 'Longitude', value: (r) => r.coordinates?.[0] },
    { title: 'Floors above ground', value: (r) => (r.wasp.floors.length ? r.wasp.floors.filter((f) => f.aboveGround).length : '') },
    { title: 'Floors below ground', value: (r) => (r.wasp.floors.length ? r.wasp.floors.filter((f) => !f.aboveGround).length : '') },
    { title: 'Best entry level', value: (r) => r.wasp.entry?.level },
    { title: 'Best entry wall', value: (r) => r.wasp.entry?.wall },
    { title: 'Search status', value: (r) => latestSearch(r.wasp)?.status },
    { title: 'Search team', value: (r) => latestSearch(r.wasp)?.team },
    { title: 'Search started', value: (r) => iso(latestSearch(r.wasp)?.started) },
    { title: 'Search ended', value: (r) => iso(latestSearch(r.wasp)?.ended) },
    { title: 'Confirmed victims', value: (r) => r.wasp.counts?.confirmedVictims },
    { title: 'Potential victims', value: (r) => r.wasp.counts?.potentialVictims },
    { title: 'Confirmed casualties', value: (r) => r.wasp.counts?.confirmedCasualties },
    { title: 'Potential casualties', value: (r) => r.wasp.counts?.potentialCasualties },
    { title: 'Open requests', value: (r) => openRequests(r.wasp) },
    { title: 'Hazards', value: (r) => r.wasp.hazards },
    { title: 'Notes', value: (r) => r.wasp.notes },
    { title: 'Created by', value: (r) => r.wasp.creatorCallsign },
    { title: 'Last updated', value: (r) => iso(r.wasp.updated) },
    { title: 'Last updated by', value: (r) => r.wasp.updatedBy },
    { title: 'UID', value: (r) => r.id },
];
/**
 * A cell as RFC 4180 has it. A text that a spreadsheet would run as a formula (it starts with `=`, `+`, `-`, `@`, a tab or a
 * return) gets a quote in front, so a note typed in the field cannot do anything when the file is opened
 */
export function cell(value: Cell): string {
    if (value === undefined || value === '') return '';
    let text = String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
export function toCsv(rows: readonly WaspRow[]): string {
    const lines = [COLUMNS.map((c) => cell(c.title)).join(',')];
    for (const row of rows) lines.push(COLUMNS.map((c) => cell(c.value(row))).join(','));
    return `${lines.join('\r\n')}\r\n`;
}
/** A name for the file that has the time in it and is safe on every file system */
export function exportName(prefix: string, now = new Date()): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${prefix}-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}
/** Save text as a file, the way the app saves a download. The byte order mark lets Excel read the UTF-8 */
export function saveText(name: string, text: string, type = 'text/csv'): void {
    const blob = new Blob(['\uFEFF', text], { type: `${type};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

const noun = (n: number): string => (n === 1 ? 'marker' : 'markers');

/**
 * What the export panel says it will export. With a search or a filter on, how many of the markers the list holds are
 * listed, which is what leaves with the export. Without one, all of them
 */
export function exportTitle(shown: number, total: number, narrowed: boolean): string {
    return narrowed ? `Export ${shown} of ${total} ${noun(total)} (filtered)` : `Export ${total} ${noun(total)}`;
}

/** The count a button of the export panel carries, as `12 markers` */
export function markerCount(shown: number): string {
    return `${shown} ${noun(shown)}`;
}

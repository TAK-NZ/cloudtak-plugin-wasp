import type { WaspRow } from './state.ts';
/** The ways ATAK's list can be put in order: by when it changed, by name, and by how far it is */
export type SortKey = 'time' | 'name' | 'distance';
export const SORTS: { key: SortKey; label: string }[] = [
    { key: 'time', label: 'Latest update' },
    { key: 'name', label: 'Name' },
    { key: 'distance', label: 'Nearest' },
];
/** Metres between two [longitude, latitude] positions */
export function distanceMetres(a: [number, number], b: [number, number]): number {
    const rad = (d: number) => (d * Math.PI) / 180;
    const dLat = rad(b[1] - a[1]);
    const dLng = rad(b[0] - a[0]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function formatDistance(metres: number): string {
    return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}
/** A copy of the rows in the order asked for. A row with no position goes last when sorting by distance */
export function sortRows(rows: readonly WaspRow[], key: SortKey, origin?: [number, number]): WaspRow[] {
    const out = [...rows];
    if (key === 'name') {
        return out.sort((a, b) => a.callsign.localeCompare(b.callsign, undefined, { numeric: true, sensitivity: 'base' }));
    }
    if (key === 'distance' && origin) {
        const far = Number.POSITIVE_INFINITY;
        const d = (r: WaspRow) => (r.coordinates ? distanceMetres(origin, r.coordinates) : far);
        return out.sort((a, b) => d(a) - d(b));
    }
    return out.sort((a, b) => (b.wasp.updated?.getTime() ?? 0) - (a.wasp.updated?.getTime() ?? 0));
}

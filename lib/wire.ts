/** Small things every writer of a WASP object needs */
export class EditError extends Error {}
/** ATAK writes a line break in notes as `NEW_LINE`, since an attribute cannot hold one */
export const toWire = (text: string): string => text.replace(/\r\n|\r|\n/g, 'NEW_LINE');

/** A new id for a request, which ATAK knows it by */
export function newUid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

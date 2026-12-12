import type { HostAttachment, HostAttachments } from './host.ts';
/**
 * A victim inside an object is not a marker of its own, so a photo of one has nowhere to be attached. It is attached to the
 * object, with the victim's uid at the start of the file's name, and the victim's row shows the files that start so. ATAK sees
 * the file as one of the object's photos, which it also is
 */
export const victimPrefix = (uid: string): string => `victim-${uid}-`;
/** The photos of one victim among the files of an object. Without a victim, all of them */
export function photosOf(files: readonly HostAttachment[], victim?: string): HostAttachment[] {
    return victim ? files.filter((f) => f.name.startsWith(victimPrefix(victim))) : [...files];
}
/** A name for a new photo of a victim that no other photo has */
export function victimPhotoName(uid: string, type: string, now = Date.now(), n = 0): string {
    const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
    return `${victimPrefix(uid)}${now.toString(36)}${n ? `-${n}` : ''}.${ext}`;
}
/** The listings and the addresses of files already asked for, so a row for each victim does not ask for all of them again */
const listed = new Map<string, HostAttachment>();
const addresses = new Map<string, string>();
export async function listCached(host: HostAttachments, hashes: string[]): Promise<HostAttachment[]> {
    const missing = hashes.filter((h) => !listed.has(h));
    if (missing.length) for (const file of await host.list(missing)) listed.set(file.hash, file);
    return hashes.map((h) => listed.get(h)).filter((f): f is HostAttachment => !!f);
}
export function remember(file: HostAttachment): void {
    listed.set(file.hash, file);
}
export async function urlCached(host: HostAttachments, hash: string): Promise<string> {
    const known = addresses.get(hash);
    if (known) return known;
    const url = await host.url(hash);
    addresses.set(hash, url);
    return url;
}

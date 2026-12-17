const TONES = ['bg-blue-lt', 'bg-teal-lt', 'bg-purple-lt', 'bg-orange-lt', 'bg-pink-lt', 'bg-cyan-lt', 'bg-lime-lt', 'bg-indigo-lt'];
/** The class of the badge of a Data Sync, chosen from its GUID so the same Data Sync has the same colour everywhere */
export function tone(guid: string): string {
    let h = 0;
    for (let i = 0; i < guid.length; i++) h = (h * 31 + guid.charCodeAt(i)) >>> 0;
    return TONES[h % TONES.length];
}

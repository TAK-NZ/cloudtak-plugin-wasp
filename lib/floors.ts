import type { FloorNaming } from './settings.ts';
import type { WaspFloor } from './schema.ts';

/**
 * ATAK numbers the floors above ground from 1 and the ones below ground from 1 too, and stores them as `Floor1`, `Floor2`.
 * The number is all that is stored. This turns it into words.
 *
 * In NZ naming the first floor above ground is the ground floor, so Floor 2 is the 1st floor, and the ones below are
 * basements. In US naming the ground floor is the 1st floor. ATAK naming keeps the numbers.
 */
function ordinal(n: number): string {
    const rest = n % 100;
    if (rest >= 11 && rest <= 13) return `${n}th`;
    return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export function aboveName(level: number, naming: FloorNaming): string {
    if (naming === 'atak') return `Floor ${level}`;
    // The US counts the ground floor as the 1st floor
    if (naming === 'us') return `${ordinal(level)} floor`;
    return level <= 1 ? 'Ground floor' : `${ordinal(level - 1)} floor`;
}

export function belowName(level: number, naming: FloorNaming): string {
    return naming === 'atak' ? `Below ground ${level}` : `Basement ${level}`;
}

/** A level as the best-entry selector holds it: 1 and up above ground, -1 and down below */
export function levelName(level: number, naming: FloorNaming): string {
    return level > 0 ? aboveName(level, naming) : belowName(-level, naming);
}

/** A name someone typed is kept. ATAK's own `Floor1` and `Floor2` are the numbers in words */
const DEFAULT_NAME = /^Floor\s*\d+$/i;

export function floorName(floor: WaspFloor, naming: FloorNaming): string {
    if (floor.name && !DEFAULT_NAME.test(floor.name.trim())) return floor.name;
    const level = floor.level ?? 1;
    return floor.aboveGround ? aboveName(level, naming) : belowName(level, naming);
}

/** The floors from the top down to the ground floor, then the basements, which is how a building stands */
export function stack(floors: WaspFloor[]): { above: WaspFloor[]; below: WaspFloor[] } {
    const above = floors.filter((f) => f.aboveGround).sort((a, b) => (b.level ?? 0) - (a.level ?? 0));
    const below = floors.filter((f) => !f.aboveGround).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    return { above, below };
}

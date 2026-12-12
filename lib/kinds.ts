/**
 * The choices ATAK's dashboards offer for the kinds of object that have one: the value each is stored as, its words, and for
 * the kinds whose icon follows the choice, the icon in the WASP iconset
 */
export interface Choice {
    value: string;
    label: string;
    /** Path in the WASP iconset, without `.png` */
    icon?: string;
}
/** A hazard's type. ATAK stores `Blockage` with a capital, the others in capitals */
export const HAZARD_TYPES: Choice[] = [
    { value: 'GENERIC', label: 'Generic', icon: 'WASP Icons/hazard_generic' },
    { value: 'FIRE', label: 'Fire', icon: 'WASP Icons/hazard_fire' },
    { value: 'HAZMAT', label: 'Hazmat', icon: 'WASP Icons/hazard_hazmat' },
    { value: 'ANIMAL', label: 'Animal', icon: 'WASP Icons/hazard_animal' },
    { value: 'Blockage', label: 'Blockage', icon: 'WASP Icons/blockage' },
];
/** How well the people sheltering in place are */
export const SHELTER_STATES: Choice[] = [
    { value: 'UNKNOWN', label: 'Unknown', icon: 'WASP Icons/shelter_in_place_unknown' },
    { value: 'HEALTHY', label: 'Healthy', icon: 'WASP Icons/shelter_in_place_healthy' },
    { value: 'PROBABLE', label: 'Probable', icon: 'WASP Icons/shelter_in_place_probable' },
    { value: 'CONFIRMED', label: 'Confirmed', icon: 'WASP Icons/shelter_in_place_confirmed' },
    { value: 'CRITICAL', label: 'Critical', icon: 'WASP Icons/shelter_in_place_critical' },
];
export const VEHICLE_TYPES: Choice[] = [
    { value: 'NOT_SET', label: 'Not Set' },
    { value: 'TWO_DOOR', label: '2-door' },
    { value: 'FOUR_DOOR', label: '4-door' },
    { value: 'TRUCK', label: 'Truck' },
    { value: 'SUV', label: 'SUV' },
    { value: 'SEMI', label: 'Semi-Truck' },
    { value: 'OTHER', label: 'Other' },
];
/** A structure's building type, and what it is built of */
export const STRUCTURE_TYPES: Choice[] = [
    { value: 'NOT_SET', label: 'Not Set' },
    { value: 'RESIDENTIAL_SINGLE', label: 'Residential Single' },
    { value: 'RESIDENTIAL_MULTI', label: 'Residential Multi' },
];
export const CONSTRUCTION_TYPES: Choice[] = [
    { value: 'NOT_SET', label: 'Not Set' },
    { value: 'WOOD', label: 'Wood' },
    { value: 'STEEL', label: 'Steel' },
    { value: 'CONCRETE', label: 'Concrete' },
    { value: 'MASONRY', label: 'Masonry' },
];
/** The rows of buttons of a victim's details, with ATAK's colours for the triage states */
export interface ToggleChoice extends Choice {
    colour?: string;
    text?: string;
}
export const TRIAGE: ToggleChoice[] = [
    { value: 'UNKNOWN', label: 'Unknown' },
    { value: 'IMMEDIATE', label: 'Immediate', colour: '#d63939' },
    { value: 'DELAYED', label: 'Delayed', colour: '#f5c518', text: '#000' },
    { value: 'MINIMAL', label: 'Minimal', colour: '#2fb344' },
    { value: 'EXPECTANT', label: 'Expectant', colour: '#1d1d1d' },
];
export const MOVEMENT: ToggleChoice[] = [
    { value: 'UNKNOWN', label: 'Unknown' },
    { value: 'AMBULATORY', label: 'Ambulatory' },
    { value: 'NON_AMBULATORY', label: 'Non-Amb' },
];
export const AGE: ToggleChoice[] = [{ value: 'UNKNOWN', label: 'Unknown' }, { value: 'ADULT', label: 'Adult' }, { value: 'CHILD', label: 'Child' }];
export const SEX: ToggleChoice[] = [{ value: 'UNKNOWN', label: 'Unknown' }, { value: 'MALE', label: 'Male' }, { value: 'FEMALE', label: 'Female' }];

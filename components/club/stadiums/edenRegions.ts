// Logical regions only: never split, clip, hide or move authored geometry.
// IDs are the existing saved-builder slots, independent of editable stand names.
export interface EdenRegion { axis: 'angle' | 'x'; start: number; end: number; ids: readonly number[] }
const angle = (start: number, end: number, ids: number[]): EdenRegion => ({ axis: 'angle', start: start*Math.PI/180, end: end*Math.PI/180, ids });
export const EDEN_REGIONS: Record<string, EdenRegion> = {
  ClubHouse: { axis: 'x', start: -28, end: 28, ids: [0,1] },
  Stand_B: angle(126,162,[3,2]), Stand_C: angle(90,126,[5,4]),
  Stand_D: angle(30,86,[8,7,6]), Stand_E: angle(8,26,[11,10,9]),
  Stand_F: angle(-21,8,[14,13,12]), Stand_G: angle(-49,-21,[16,15]),
  Stand_H: angle(-77,-49,[18,17]), Stand_J: angle(-100,-77,[19]),
  Stand_K: angle(-130,-100,[20]), Stand_L: angle(-162,-130,[21]),
  // Legacy High Court Pavilion slots correspond to the north recess, not a
  // fabricated second pavilion. Keep these IDs so existing saves remain valid.
  SightScreen_North: { axis: 'x', start: -13, end: 13, ids: [22,23] },
};

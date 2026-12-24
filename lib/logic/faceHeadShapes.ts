export type HeadShape = {
  name: string;
  /** Clean-shaven artwork cell, also used to align the interchangeable parts. */
  base: number;
  /** Kept at its original index so existing face recipes still render. */
  retired?: true;
  /** Changes in half-width, as fractions of the portrait. */
  /** Default random pool uses a lower weight for similar fuller silhouettes. */
  occasional?: true;
  /** Inset below the cheekbone, fading out before the jaw. */
  cheekInset?: number;
  forehead?: number;
  cheek?: number;
  jaw?: number;
  chin?: number;
  /** Vertical changes in the crown and chin, as fractions of the portrait. */
  crownDrop?: number;
  chinDrop?: number;
  /** Height of the jaw corner, relative to the painted chin. */
  jawCorner?: number;
  /** Extra vertical displacement at the centre of the chin only. */
  chinTip?: number;
};

// IDs 0–15 keep their previous base artwork and option order. The adjustments
// shape the silhouette locally, with no whole-face scaling.
export const HEAD_SHAPES: readonly HeadShape[] = [
  { name: "Oval", cheekInset: .014, base: 0 },
  { name: "Round", occasional: true, base: 1, cheek: -.007, jaw: -.011, chin: -.010, chinDrop: -.014 },
  { name: "Square", cheekInset: .014, base: 2, jaw: -.012, chin: -.012, chinDrop: -.012 },
  { name: "Long oval", base: 3, retired: true, forehead: .005, cheek: .017, jaw: .020, chin: .012, crownDrop: .023, chinDrop: -.045 },
  { name: "Heart", base: 4, forehead: -.008, jaw: .010, chin: .010, chinDrop: -.020 },
  { name: "Diamond", cheekInset: .014, base: 5, cheek: .004, jaw: .008, chin: .009, chinDrop: -.015 },
  { name: "Broad jaw", cheekInset: .021, base: 6, forehead: .002, cheek: -.008, jaw: -.010, chin: -.025, chinDrop: -.025 },
  { name: "Soft jaw", base: 7, cheek: -.003, jaw: .003, chin: -.004, chinDrop: -.017 },
  { name: "Wide oval", cheekInset: .014, occasional: true, base: 0, forehead: .010, cheek: .012, jaw: .005, chin: .003, chinDrop: -.008 },
  { name: "Compact round", occasional: true, base: 1, forehead: -.005, cheek: -.004, jaw: -.012, chin: -.010, crownDrop: .007, chinDrop: -.032 },
  { name: "Straight jaw", cheekInset: .006, base: 2, forehead: -.005, cheek: .001, jaw: -.003, chin: -.011, crownDrop: .008, chinDrop: -.011 },
  { retired: true, name: "Narrow oval", base: 0, forehead: -.007, cheek: -.008, jaw: -.005, chin: -.006 },
  { name: "Gentle taper", cheekInset: .014, base: 4, forehead: -.006, cheek: .001, jaw: -.004, chin: .002, chinDrop: -.026 },
  { retired: true, name: "Oval with a soft taper", base: 5, forehead: .006, cheek: .007, jaw: .002, chin: .004, chinDrop: -.020 },
  { name: "Full lower face", occasional: true, base: 6, forehead: .004, cheek: -.004, jaw: -.020, chin: -.018, chinDrop: -.035 },
  { retired: true, name: "Wide forehead", cheekInset: .014, base: 7, forehead: .017, cheek: .006, jaw: -.014, chin: -.012, chinDrop: -.026 },
  { name: "Full cheeks", base: 0, retired: true, forehead: .002, cheek: .023, jaw: .003, chin: .004, crownDrop: .013, chinDrop: -.015 },
  { name: "Rounded chin", base: 1, forehead: -.012, cheek: -.013, jaw: -.019, chin: -.001, crownDrop: -.011, chinDrop: -.007 },
  { name: "Soft square", cheekInset: .014, base: 2, forehead: .007, cheek: .009, jaw: -.021, chin: -.018, crownDrop: -.014, chinDrop: -.018 },
  { name: "Oval with straight sides", base: 3, retired: true, forehead: .012, cheek: .020, jaw: .028, chin: .016, crownDrop: .018, chinDrop: -.055 },
  { name: "Soft heart", base: 4, forehead: -.016, jaw: .014, chin: .013, crownDrop: -.014, chinDrop: -.021 },
  { name: "Defined chin", cheekInset: .014, base: 5, forehead: .006, cheek: -.001, jaw: .012, chin: .020, crownDrop: .014, chinDrop: -.008 },
  { name: "Rounded square", base: 6, forehead: .004, cheek: -.010, jaw: -.036, chin: -.021, crownDrop: -.011, chinDrop: -.036 },
  { name: "Gentle oval", base: 7, forehead: -.009, cheek: -.014, jaw: -.014, chin: -.007, crownDrop: -.011, chinDrop: -.014 },
  { name: "Oval with a rounded jaw", base: 0, forehead: -.006, cheek: .006, jaw: .012, chin: .008, crownDrop: -.016, chinDrop: -.021 },
  { name: "Round with a defined chin", occasional: true, base: 1, forehead: .004, cheek: -.008, jaw: -.019, chin: .003, crownDrop: .009, chinDrop: -.012 },
  { name: "Square with soft cheeks", base: 2, retired: true, forehead: .010, cheek: .016, jaw: -.009, chin: -.017, crownDrop: .012, chinDrop: -.015 },
  { name: "Narrow with a rounded chin", base: 3, retired: true, forehead: .002, cheek: .011, jaw: .015, chin: .021, crownDrop: .030, chinDrop: -.043 },
  { name: "Heart with soft cheeks", occasional: true, base: 4, forehead: -.014, cheek: .010, jaw: .008, chin: .012, crownDrop: .013, chinDrop: -.021 },
  { name: "Oval with high cheeks", base: 5, retired: true, forehead: .011, cheek: .023, jaw: .014, chin: .012, crownDrop: -.012, chinDrop: -.023 },
  { name: "Broad with a soft chin", cheekInset: .014, base: 6, forehead: -.007, cheek: -.015, jaw: -.028, chin: -.011, crownDrop: .009, chinDrop: -.031 },
  { name: "Full oval", occasional: true, base: 7, forehead: .010, cheek: .015, jaw: .004, chin: -.006, crownDrop: .014, chinDrop: -.027 },
  { name: "Balanced oblong", base: 3, forehead: .008, cheek: .013, jaw: .015, chin: .012, crownDrop: .019, chinDrop: -.038 },
  { name: "Rounded cheeks", base: 0, forehead: .004, cheek: .013, jaw: -.005, chin: -.004, chinDrop: -.016 },
  { name: "Soft angular jaw", base: 2, forehead: -.004, cheek: .007, cheekInset: .006, jaw: -.013, chin: -.007, chinDrop: -.018 },
  { name: "Oval with a soft taper", base: 5, forehead: .006, cheek: .007, jaw: .002, chin: .004, chinDrop: -.020 },
  // The same contour is applied to the face, hair, beard and ears together.
  { retired: true, name: "High cheeks, tapered jaw", base: 0, cheek: .017, cheekInset: .010, jaw: -.016, chin: -.012, jawCorner: .089, chinTip: .009 },
  { retired: true, name: "Short square", base: 2, forehead: .006, cheek: .002, jaw: .010, chin: .015, jawCorner: .050, chinDrop: -.029, chinTip: -.005 },
  { retired: true, name: "Long tapered jaw", base: 5, cheek: .006, jaw: -.011, chin: -.016, jawCorner: .106, chinTip: .013 },
  { retired: true, name: "Broad upper face", base: 4, forehead: .013, cheek: .014, jaw: -.016, chin: -.009, jawCorner: .085, chinDrop: -.012 },
  { retired: true, name: "Soft tapered oval", base: 9 },
  { retired: true, name: "Rounded oblong", base: 11, forehead: .017, cheek: .020, jaw: .017, chin: .010, crownDrop: .023, chinDrop: -.030 },
  { retired: true, name: "Full oval, rounded chin", base: 14, forehead: .003, cheek: -.004, jaw: -.014, chin: -.012, chinDrop: -.009 },
  { name: "Soft pear", base: 7, forehead: -.019, cheek: -.007, jaw: .016, chin: .004, jawCorner: .075, chinDrop: -.015 },
  { retired: true, name: "Tapered oval", base: 12, forehead: -.029, cheek: .006, jaw: .012, chin: .009 },
  { name: "High angular jaw", base: 2, forehead: -.013, cheek: .008, cheekInset: .013, jaw: .003, chin: -.021, jawCorner: .105, chinTip: .006 },
  { retired: true, name: "Oval", cheekInset: .014, base: 0 },
  { retired: true, name: "Broad cheekbones, flat chin", base: 5, cheek: .021, jaw: .005, chin: .016, jawCorner: .089, chinDrop: -.016, chinTip: -.009 },
  { name: "Sculpted cheeks", base: 8 },
  { name: "Soft tapered oval", base: 9 },
  { name: "Compact broad chin", base: 10 },
  { retired: true, name: "Rounded oblong", base: 11, forehead: .017, cheek: .020, jaw: .017, chin: .010, crownDrop: .023, chinDrop: -.030 },
  { name: "Tapered oval", base: 12, forehead: -.029, cheek: .006, jaw: .012, chin: .009 },
  { name: "Angular cleft chin", base: 13 },
  { name: "Rounded broad jaw", base: 14, forehead: -.014, cheek: -.019, jaw: -.023, chin: -.014, chinDrop: -.027, crownDrop: .012 },
  { name: "Wide temples, short oval", base: 15 },
  { name: "Soft everyday oval", base: 9, forehead: -.007, cheek: -.005, jaw: .003, chin: .003 },
  { name: "Relaxed square", base: 10, jaw: -.010, chin: -.009, chinDrop: -.006 },
  { retired: true, name: "Rounded oblong", base: 11, forehead: .017, cheek: .020, jaw: .017, chin: .010, crownDrop: .023, chinDrop: -.030 },
  { name: "Full oval, rounded chin", base: 14, forehead: .003, cheek: -.004, jaw: -.014, chin: -.012, chinDrop: -.009 },
  { name: "High rounded cheeks", base: 16 },
  { name: "Broad soft jaw", base: 17 },
  { name: "Tapered high cheeks", base: 18 },
  { name: "Compact oval", base: 19 },
  { name: "Rounded temples", base: 20 },
  { name: "Narrow soft jaw", base: 21 },
  { name: "Low rounded jaw", base: 22 },
  { name: "Full cheek taper", base: 23 },
  { name: "Fine oval", base: 24 },
  { name: "Flat chin", base: 25 },
  { name: "Soft full cheeks", base: 26 },
  { name: "Fine taper", base: 27 },
  { name: "Straight cheeks", base: 28 },
  { retired: true, name: "Square taper", base: 29 },
  { name: "Wide soft jaw", base: 30 },
  { name: "High soft oval", base: 31 },
];

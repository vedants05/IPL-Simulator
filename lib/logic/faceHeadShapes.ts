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
  { name: "Narrow oval", base: 0, forehead: -.007, cheek: -.008, jaw: -.005, chin: -.006 },
  { name: "Gentle taper", cheekInset: .014, base: 4, forehead: -.006, cheek: .001, jaw: -.004, chin: .002, chinDrop: -.026 },
  { name: "Defined cheekbones", cheekInset: .014, base: 5, forehead: .002, cheek: .012, jaw: .006, chin: .009, chinDrop: -.018 },
  { name: "Full lower face", occasional: true, base: 6, forehead: .004, cheek: -.004, jaw: -.020, chin: -.018, chinDrop: -.035 },
  { name: "Wide forehead", cheekInset: .014, base: 7, forehead: .017, cheek: .006, jaw: -.014, chin: -.012, chinDrop: -.026 },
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
];

type PitchSurfaceFamily = "batting" | "pace" | "seam" | "balanced" | "turner" | "cracked";

const SURFACE_STYLE_BY_TYPE: Partial<Record<string, readonly [PitchSurfaceFamily, string]>> = {
  "Flat Track": ["batting", "#d4a574"],
  "Hard Flat Deck": ["batting", "#d7b78e"],
  "Ultra-Flat Track": ["batting", "#e4c093"],
  "Belter": ["batting", "#d99962"],
  "Ultra-Flat Batting Track": ["batting", "#e1b380"],
  "Flat Batting Track": ["batting", "#c99464"],
  "Hard Red Soil with High Bounce": ["pace", "#bd6948"],
  "Hard and Bouncy": ["pace", "#b37357"],
  "High Bounce and Pace": ["pace", "#a95740"],
  "High Pace and Bounce": ["pace", "#b87951"],
  "Green and Moist": ["seam", "#547544"],
  "Seam Friendly": ["seam", "#71844b"],
  "Grass and Seam Friendly": ["seam", "#638346"],
  "Balanced Clay": ["balanced", "#927355"],
  "Even Contest": ["balanced", "#aa8666"],
  "Balanced True-Bounce Surface": ["balanced", "#b59872"],
  "Balanced Contest": ["balanced", "#a18465"],
  "Slow and Dry": ["turner", "#b29c77"],
  "Turn and Bounce": ["turner", "#c08359"],
  "Traditional Dry and Low": ["turner", "#c4a77e"],
  "Low and Slow": ["turner", "#80705b"],
  "Low and Gripping": ["turner", "#958270"],
  "Low Bounce and Spin": ["turner", "#a08b6c"],
  "Low and Dry": ["turner", "#bba784"],
  "Extreme Spin and Grip": ["turner", "#9f8b75"],
  "Dry and Spin Friendly": ["turner", "#c09c71"],
  "Slow and Difficult to Time": ["turner", "#a89376"],
  "Dry and Cracked": ["cracked", "#bda78d"],
  "Variable and Uneven": ["cracked", "#aa9075"],
  "Dry, Worn and Low Scoring": ["cracked", "#c7aa80"],
};

export function getPitchSurfaceStyle(type: string): readonly [PitchSurfaceFamily, string] {
  return SURFACE_STYLE_BY_TYPE[type] ?? ["balanced", "#a48563"];
}

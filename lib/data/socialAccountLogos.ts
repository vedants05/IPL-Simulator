const brandedSocialAccounts = new Set([
  "Cricinfo",
  "Cricbuzz",
  "IPL Daily",
  "IPL Match Desk",
  "Straight Drive Wire",
  "The Boundary Post",
  "League Notebook",
  "Between Editions",
  "Pavilion Dispatch",
  "Under Lights Desk",
  "The Crease Report",
  "The Bowling Ledger",
  "Chepauk Dispatch",
  "Wankhede Wire",
  "Bengaluru Boundary",
  "Eden Notebook",
  "Jaipur Journal",
  "Uppal Update",
  "Motera Mail",
  "Punjab Press Box",
  "Ekana Echo",
  "Delhi Dugout Desk",
  "Dot Ball Index",
  "The Over Counter",
  "Boundary Census",
  "Wicket Register",
  "The Chase Chart",
  "Batting Almanac",
  "Spell Tracker",
  "Partnership Log",
]);

export function socialAccountLogo(username: string): string | undefined {
  if (!brandedSocialAccounts.has(username)) return undefined;
  const slug = username.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `/social-logos/${slug}.png`;
}

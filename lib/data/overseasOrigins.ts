/** Domestic cricket areas for fictional players. A county denotes a pathway,
 * not a claim about a real player's birthplace or contract. */
export const OVERSEAS_ORIGINS: Record<string, readonly string[]> = {
  England: ["Derbyshire", "Durham", "Essex", "Glamorgan", "Gloucestershire", "Hampshire", "Kent", "Lancashire", "Leicestershire", "Middlesex", "Northamptonshire", "Nottinghamshire", "Somerset", "Surrey", "Sussex", "Warwickshire", "Worcestershire", "Yorkshire"],
  Australia: ["New South Wales", "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia"],
  "South Africa": ["Western Province", "Boland", "Eastern Province", "Gauteng", "KwaZulu-Natal", "Northerns", "Free State", "North West", "Easterns", "Border", "South Western Districts"],
  "New Zealand": ["Auckland", "Northern Districts", "Central Districts", "Wellington", "Canterbury", "Otago"],
  "West Indies": ["Barbados", "Jamaica", "Trinidad and Tobago", "Guyana", "Antigua and Barbuda", "Saint Lucia", "Grenada", "Dominica", "Saint Vincent and the Grenadines", "Saint Kitts and Nevis"],
  "Sri Lanka": ["Western Province", "Southern Province", "Central Province", "Eastern Province", "Northern Province", "North Western Province", "North Central Province", "Uva", "Sabaragamuwa"],
  Bangladesh: ["Dhaka", "Chattogram", "Khulna", "Sylhet", "Barishal", "Rajshahi", "Rangpur", "Mymensingh"],
  Afghanistan: ["Band-e-Amir", "Mis Ainak", "Speen Ghar", "Amo", "Boost"],
  Ireland: ["Leinster", "Munster", "Northern Cricket Union", "North West"],
  Zimbabwe: ["Harare", "Bulawayo", "Midlands", "Manicaland", "Masvingo", "Mashonaland East", "Mashonaland West", "Mashonaland Central", "Matabeleland North", "Matabeleland South"],
  Netherlands: ["North Holland", "South Holland", "Utrecht", "Gelderland", "Overijssel"],
  Nepal: ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"],
  "United States": ["California", "Texas", "New York", "New Jersey", "Florida", "Illinois", "Georgia", "Washington"],
  "United Arab Emirates": ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain"],
  Namibia: ["Khomas", "Erongo", "Otjozondjupa", "Oshana", "Hardap"],
};

export function overseasOrigin(country: string | undefined, seed: number) {
  if (!country || !Object.hasOwn(OVERSEAS_ORIGINS, country)) return undefined;
  const areas = OVERSEAS_ORIGINS[country];
  return areas[seed % areas.length];
}

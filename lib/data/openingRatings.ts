import type { Player } from "../types";

// Only migrate the previous opening ceiling, never a developed or edited value.
export function correctOpeningPotential(player: Player): Player {
  if (player.id !== "allah-ghazanfar" || player.potentialBowling !== 90 || player.currentBowling > 85) return player;
  return {...player, potentialBowling: 85, auctionPotentialRating: undefined};
}
export const openingAbilityLimits: Readonly<Record<string, number>> = {
  "mustafizur-rahman": 79,
  "matt-henry": 79,
  "keshav-maharaj": 75,
  "lockie-ferguson": 76,
  "kusal-mendis": 76,
  "matthew-short": 75,
  "akash-madhwal": 72,
  "ben-duckett": 76,
  "gus-atkinson": 75,
  "kamindu-mendis": 74,
  "luke-wood": 73,
  "mitchell-owen": 75,
  "jhye-richardson": 74,
  "jamie-smith": 75,
  "ks-bharat": 69,
  "allah-ghazanfar": 76,
  "maheesh-theekshana": 75,
  "mahipal-lomror": 71,
  "yashvardhan-dalal": 66,
  "mangesh-yadav": 68,
  "naman-tiwari": 65,
  "rahmanullah-gurbaz": 74,
  "mayank-markande": 72,
  "kumar-kartikeya": 72,
  "himmat-singh": 69,
  "taskin-ahmed": 76,
  "karun-nair": 72,
  "deepak-hooda": 72,
  "mujeeb-ur-rahman": 74,
  "umran-malik": 73,
  "pathum-nissanka": 75,
  "gerald-coetzee": 76,
  "dilshan-madushanka": 74,
  "ajay-mandal": 70,
  "robin-minz": 69,
  "rs-ambrish": 68,
  "swastik-chikara": 68,
  "kuldip-yadav": 67,
};

export function applyOpeningAbility(player: Player): Player {
  player = correctOpeningPotential(player);
  const limit = openingAbilityLimits[player.id];
  if (limit === undefined) return player;
  return {
    ...player,
    currentBatting: Math.min(limit, player.currentBatting),
    currentBowling: Math.min(limit, player.currentBowling),
  };
}

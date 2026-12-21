export const REMOVED_PLAYING_PROFILE_IDS = ["ajinkya-rahane", "ms-dhoni", "daryl-mitchell"] as const;

const removedProfiles = new Set<string>(REMOVED_PLAYING_PROFILE_IDS);

export function isRemovedPlayingProfile(id: string, name?: string): boolean {
  return removedProfiles.has(id) || (name !== undefined && removedProfiles.has(
    name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, ""),
  ));
}

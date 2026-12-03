export interface StaffDirectoryPayload {
  members: Array<Record<string, unknown> & { id: string }>;
  assignments: Array<{
    staff_id: string;
    team_id: string;
    role: string;
    start_season: number;
  }>;
  error?: string;
}

let cachedDirectory: StaffDirectoryPayload | null = null;
let directoryRequest: Promise<StaffDirectoryPayload> | null = null;

type DirectoryMember = StaffDirectoryPayload["members"][number];
const memberRequests = new Map<string, Promise<DirectoryMember | null>>();

export async function loadStaffMember(id: string): Promise<DirectoryMember | null> {
  if (cachedDirectory || directoryRequest) {
    const directory = cachedDirectory ?? await directoryRequest!;
    return directory.members.find(member => member.id === id) ?? null;
  }
  const existing = memberRequests.get(id);
  if (existing) return existing;
  const request = fetch(`/api/staff?id=${encodeURIComponent(id)}`, { cache: "no-store" })
    .then(async response => {
      const payload = await response.json() as StaffDirectoryPayload;
      if (!response.ok) throw new Error(payload.error || "Unable to load staff");
      return payload.members.find(member => member.id === id) ?? null;
    }).catch(error => {
      if (memberRequests.get(id) === request) memberRequests.delete(id);
      throw error;
    });
  memberRequests.set(id, request);
  return request;
}

export const getCachedStaffDirectory = () => cachedDirectory;

/** Share the immutable starting directory across every page in this session. */
export function loadStaffDirectory(force = false): Promise<StaffDirectoryPayload> {
  if (force) {
    memberRequests.clear();
    cachedDirectory = null;
    directoryRequest = null;
  }
  if (cachedDirectory) return Promise.resolve(cachedDirectory);
  if (directoryRequest) return directoryRequest;

  directoryRequest = fetch("/api/staff", { cache: "no-store" })
    .then(async (response) => {
      const result = await response.json() as StaffDirectoryPayload;
      if (!response.ok) throw new Error(result.error || "Unable to load staff");
      if (!result.members?.length) throw new Error(result.error || "The staff directory is empty.");
      cachedDirectory = result;
      memberRequests.clear();
      return result;
    })
    .finally(() => {
      directoryRequest = null;
    });
  return directoryRequest;
}

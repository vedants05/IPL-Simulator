import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readDesktopData } from "@/lib/server/desktopData";
import { mapRowsToPlayers, withOpeningRoster } from "@/lib/supabase/fetchPlayers";
import { supabase } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function encodeRoster(players: ReturnType<typeof withOpeningRoster>) {
  const body = JSON.stringify(players);
  return { body, etag: '"' + createHash("sha256").update(body).digest("hex") + '"' };
}
let desktopRoster: ReturnType<typeof encodeRoster> | undefined;

function rosterResponse(request: Request, roster: ReturnType<typeof encodeRoster>) {
  const headers = { ETag: roster.etag, "Cache-Control": "private, no-cache", "Content-Type": "application/json" };
  return request.headers.get("if-none-match") === roster.etag
    ? new Response(null, { status: 304, headers })
    : new Response(roster.body, { headers });
}

export async function GET(request: Request) {
  try {
    if (desktopRoster) return rosterResponse(request, desktopRoster);
    const bundled = await readDesktopData("players");
    if (bundled) {
      desktopRoster = encodeRoster(withOpeningRoster(bundled));
      return rosterResponse(request, desktopRoster);
    }
    const { data, error } = await supabase
      .from("players")
      .select("*")
      .order("name", { ascending: true });

    if (error) {
      console.error("Supabase error fetching players:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data || data.length === 0) {
      return NextResponse.json({ error: "No player data found in Supabase" }, { status: 404 });
    }

    const players = withOpeningRoster(mapRowsToPlayers(data));
    return rosterResponse(request, encodeRoster(players));
  } catch (error: any) {
    console.error("API error fetching players from Supabase:", error);
    return NextResponse.json({ error: error?.message || "Unknown error" }, { status: 500 });
  }
}

import { useEffect, useState } from "react";
import { savedInternationalVenue } from "@/lib/data/internationalVenues";
import { internationalProfileName, internationalStorageKey, internationalTeamName, type InternationalCareerState } from "@/lib/logic/international";
import { SMAT_TEAMS, smatStorageKey } from "@/lib/logic/smat";
import { parseSmatCareer } from "@/lib/logic/smatStorage";
import type { StadiumFixture } from "@/lib/logic/stadiumProfile";
import { loadInternationalCareer, subscribeInternationalCareer } from "@/lib/storage/internationalStorage";

const stadiumDomesticTeamNames = new Map(SMAT_TEAMS.map(team => [team.id, team.name]));
const domesticName = (id: string) => stadiumDomesticTeamNames.get(id) ?? id;

type VenueMatch = { season: number; match: StadiumFixture };
const emptyMatches: VenueMatch[] = [];
const overs = (balls: number) => Math.floor(balls / 6) + balls % 6 / 10;

export function useCatalogueStadiumFixtures(venueId: string | undefined, saveId: string, teamId: string, seed: string) {
  const internationalKey = internationalStorageKey(saveId || seed || teamId || "career");
  const domesticKey = smatStorageKey(saveId || teamId || seed || "career");
  const [data, setData] = useState<{ venueId: string; internationalKey: string; domesticKey: string; matches: VenueMatch[] }>();
  useEffect(() => {
    if (!venueId) return;
    let active = true;
    let updated = false;
    const domestic: VenueMatch[] = [];
    try {
      const value = localStorage.getItem(domesticKey);
      const season = value ? parseSmatCareer(value)?.activeSeason : undefined;
      season?.fixtures.forEach((fixture, index) => {
        if (fixture.venueId !== venueId) return;
        const innings = (card: NonNullable<typeof fixture.scorecard>["inningsA"]) => ({
          batting: card.batting.map(row => ({ ...row, id: row.playerId, notOut: !row.dismissed })),
          bowling: card.bowling.map(row => ({ ...row, id: row.playerId, overs: overs(row.balls), runsConceded: row.runs })),
        });
        domestic.push({ season: season.season, match: {
          ...fixture, matchNumber: index + 1, label: "SMAT",
          teamA: domesticName(fixture.teamA), teamB: domesticName(fixture.teamB),
          winner: fixture.winner && domesticName(fixture.winner),
          battingFirstTeamId: fixture.battingFirst && domesticName(fixture.battingFirst),
          scoreA: fixture.scoreA && { ...fixture.scoreA, overs: overs(fixture.scorecard?.inningsA.balls ?? 0) },
          scoreB: fixture.scoreB && { ...fixture.scoreB, overs: overs(fixture.scorecard?.inningsB.balls ?? 0) },
          scorecard: fixture.scorecard && { inningsA: innings(fixture.scorecard.inningsA), inningsB: innings(fixture.scorecard.inningsB) },
          archivedResultText: fixture.wonInSuperOver ? "Won in the Super Over" : undefined,
        } });
      });
    } catch { /* Some saves predate the SMAT archive. */ }

    function update(career: InternationalCareerState | null) {
      if (!active || !venueId) return;
      const years = career ? [career, ...career.history] : [];
      const matches = [...domestic];
      for (const year of years) for (const fixture of year.fixtures) {
        if ((fixture.venueId ?? savedInternationalVenue(fixture.venue)?.id) !== venueId) continue;
        const name = (id: string) => ("profileNames" in year ? year.profileNames?.[id] : undefined)
          ?? (career ? internationalProfileName(career, id) : id);
        const innings = (card: NonNullable<typeof fixture.scorecard>[number]) => ({
          batting: card.batting.map(([id, runs, balls, dismissed]) => ({ id, name: name(id), runs, balls, notOut: !dismissed })),
          bowling: card.bowling.map(([id, balls, runsConceded, wickets]) => ({ id, name: name(id), overs: overs(balls), runsConceded, wickets })),
        });
        const score = (figures: typeof fixture.scoreA, card?: NonNullable<typeof fixture.scorecard>[number]) =>
          figures && { runs: figures[0], wickets: figures[1], overs: overs(card?.bowling.reduce((total, row) => total + row[1], 0) ?? 0) };
        matches.push({ season: year.season, match: {
          ...fixture, label: fixture.stage === "bilateral" ? "T20I" : "T20 World Cup",
          teamA: internationalTeamName(fixture.teamA), teamB: internationalTeamName(fixture.teamB),
          winner: fixture.winner && internationalTeamName(fixture.winner),
          battingFirstTeamId: internationalTeamName(fixture.teamA),
          scoreA: score(fixture.scoreA, fixture.scorecard?.[0]), scoreB: score(fixture.scoreB, fixture.scorecard?.[1]),
          scorecard: fixture.scorecard && { inningsA: innings(fixture.scorecard[0]), inningsB: innings(fixture.scorecard[1]) },
        } });
      }
      matches.sort((a, b) => (a.match.date ?? "").localeCompare(b.match.date ?? ""));
      setData({ venueId, internationalKey, domesticKey, matches });
    }

    const unsubscribe = subscribeInternationalCareer((id, state) => {
      if (id === internationalKey) { updated = true; update(state); }
    });
    void loadInternationalCareer(internationalKey).then(state => { if (!updated) update(state); }).catch(() => { if (!updated) update(null); });
    return () => { active = false; unsubscribe(); };
  }, [venueId, internationalKey, domesticKey]);
  return data?.venueId === venueId && data?.internationalKey === internationalKey && data.domesticKey === domesticKey
    ? data.matches : emptyMatches;
}

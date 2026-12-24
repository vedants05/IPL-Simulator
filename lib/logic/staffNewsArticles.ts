import { getClubOwnership, type OwnershipArchetype } from "../data/clubOwnership";
import { getStaffContractSeed } from "../data/staffContractSeeds";
import type { LeagueHistorySeason } from "../data/leagueHistory";
import type { CareerStaffState } from "./staffContracts";
import { addNewsDays, newsWindowEnd } from "./newsArticlePolicy";

const leadershipQuotes: Record<OwnershipArchetype, { hire: string; fire: string }> = {
  patron_continuity: {
    hire: "We wanted someone who could build on the work already done here. We'll give the coaching staff room to do that in their own way.",
    fire: "We put a lot of weight on continuity, which is why this was a difficult decision. We thank him for the time and care he put into the club.",
  },
  brand_legacy: {
    hire: "Our supporters expect us to compete deep into the tournament. We want a coaching group that can prepare players for those big nights.",
    fire: "We owe our supporters a side that competes for honours. We felt a change in the coaching group gave us a better chance of meeting that standard.",
  },
  corporate_analytical: {
    hire: "We wanted someone who could turn our analysis into clear plans the players can use on match day. That's where we see the fit.",
    fire: "We looked at the results alongside the way the side was progressing. Taken together, those gave us enough reason to change course.",
  },
  hands_on_volatile: {
    hire: "We want to see a clear plan early. The players should know exactly what's expected of them by the time the tournament starts.",
    fire: "We felt the team needed a different direction, and we wanted to make that call early enough for the next coach to shape preparations.",
  },
  private_equity: {
    hire: "There is enough quality in this squad to get more out of it. We were looking for someone who could give the players clearer roles and make better use of our depth.",
    fire: "We've invested in the squad and the support around it. We felt a change gave us a better chance of turning that investment into results.",
  },
  youth_innovator: {
    hire: "We want a coach who can give young players a real route into the XI and help them keep their place once they get a chance.",
    fire: "Our next coach needs to help the younger players take on more responsibility while keeping the side competitive. We felt a change was the right way to move that work forward.",
  },
};

function clubLeadershipComment(teamId: string, hiring: boolean): string {
  const ownership = getClubOwnership(teamId);
  const quote = leadershipQuotes[ownership.ownership_archetype][hiring ? "hire" : "fire"];
  if (ownership.ceo_name && ownership.ceo_media_presence >= 12 && ownership.ceo_involvement >= 10) {
    return `“${quote}” — ${ownership.ceo_name}, club CEO.`;
  }
  const speaker = ownership.meddling_frequency >= 13 ? "club ownership" : "the club's board";
  return `“${quote}” — statement from ${speaker}.`;
}

/** Staff news describes the dated event, never an inferred current vacancy. */
export function buildStaffNewsArticles(
  staff: Pick<CareerStaffState, "newsEvents"> & Partial<Pick<CareerStaffState, "employmentHistory" | "performanceReviews">> & {
    contracts: Record<string, Pick<CareerStaffState["contracts"][string], "fullName"> & Partial<CareerStaffState["contracts"][string]>>;
    generatedProfiles: Record<string, { full_name: string }>;
  },
  teamName: (id: string) => string,
  userTeamId: string,
  currentDate: string,
  seasons: readonly LeagueHistorySeason[] = [],
) {
  const events = staff.newsEvents.filter((event) => event.publishedOn <= currentDate);
  const name = (id: string | null | undefined) => id
    ? staff.contracts[id]?.fullName ?? staff.generatedProfiles[id]?.full_name ?? "A staff member"
    : "The head coach";
  const dismissalFor = (event: typeof events[number]) => events
    .filter((candidate) => candidate.kind === "head_coach_sacked" && candidate.teamId === event.teamId
      && candidate.publishedOn <= event.publishedOn
      && event.publishedOn <= addNewsDays(candidate.publishedOn, 7)
      && !events.some((appointment) => appointment.teamId === event.teamId
        && appointment.kind === "head_coach_appointed" && appointment.publishedOn > candidate.publishedOn
        && appointment.publishedOn <= event.publishedOn))
    .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn))[0];

  return events.flatMap((event) => {
    const club = teamName(event.teamId);
    const person = name(event.staffId);
    const dismissal = event.kind === "head_coach_vacancy" ? dismissalFor(event) : undefined;
    if (event.kind === "head_coach_sacked" && events.some((candidate) =>
      candidate.kind === "head_coach_vacancy" && dismissalFor(candidate)?.id === event.id)) return [];

    const departure = dismissal ?? (event.kind === "head_coach_sacked" ? event : undefined);
    let title: string;
    let subheading: string;
    let content: string;
    let priority = 60;
    let duration = 14;
    switch (event.kind) {
      case "staff_retired":
        title = `${person} retires${event.teamId === "league" ? " from coaching" : ` from ${club}'s staff`}`;
        subheading = "A coaching career comes to a close.";
        content = `${person} has retired from staff duties${event.teamId === "league" ? "" : ` with ${club}`}. The departure has been confirmed in the league's staff records.`;
        break;
      case "staff_poached": {
        const former = event.sourceTeamId ? ` from ${teamName(event.sourceTeamId)}` : "";
        title = `${club} recruit ${person}${former}`;
        subheading = "The staff move has been completed.";
        content = `${club} have completed the recruitment of ${person}${former}. The move is now confirmed.`;
        break;
      }
      case "head_coach_appointed": {
        const contract = event.staffId ? staff.contracts[event.staffId] : undefined;
        const previousRoles = (staff.employmentHistory ?? []).filter(record => record.staffId === event.staffId
          && record.teamId && record.effectiveOn < event.publishedOn && record.kind === "appointed")
          .sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn));
        const previousRole = previousRoles[0];
        const internal = event.appointmentContext?.internal ?? event.id.includes(":internal:");
        const end = event.appointmentContext ? event.appointmentContext.endSeason
          : contract?.teamId === event.teamId && contract.joinedOn === event.publishedOn ? contract.endSeason : undefined;
        const year = Number(event.publishedOn.slice(0, 4));
        const lastCampaign = seasons.filter(season => season.season < year
          || (season.season === year && event.publishedOn >= `${year}-06-01`))
          .sort((a, b) => b.season - a.season)[0];
        const standing = lastCampaign?.standings?.find(row => row.teamId === event.teamId);
        const position = lastCampaign?.teamOutcomes?.[event.teamId]?.leaguePosition
          ?? (standing && lastCampaign?.standings ? lastCampaign.standings.indexOf(standing) + 1 : undefined);
        const predecessor = events.findLast(candidate => candidate.kind === "head_coach_sacked"
          && candidate.teamId === event.teamId && candidate.staffId !== event.staffId
          && candidate.publishedOn <= event.publishedOn && event.publishedOn <= addNewsDays(candidate.publishedOn, 60));
        const record = (staff.performanceReviews ?? []).filter(review => review.headCoachStaffId === event.staffId
          && (review.season < year || (review.season === year && event.publishedOn >= `${year}-06-01`)))
          .sort((a, b) => b.season - a.season);
        const titles = record.filter(review => review.wonTitle);
        const previousReview = record[0];
        const variant = event.id.split("").reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3;
        title = internal ? `${club} promote ${person} to head coach` : [
          `${club} turn to ${person} to lead the coaching staff`,
          `${person} takes charge at ${club}`,
          `${club} put ${person} in charge for the next campaign`,
        ][variant];
        subheading = predecessor ? `${person} takes over following ${name(predecessor.staffId)}'s departure.`
          : end ? `${person} takes charge on a deal running through the ${end} season.`
            : internal ? "The franchise has promoted from within its coaching staff."
              : `${club} have filled the head-coach role ahead of their next campaign.`;
        const opening = internal
          ? `${club} have promoted ${person} to lead their coaching staff. The appointment gives the squad a familiar face in charge.`
          : `${club} have appointed ${person} as head coach${predecessor ? `, succeeding ${name(predecessor.staffId)}` : ""}.`;
        const terms = end ? `The contract runs through the ${end} IPL season.`
          : end === null ? "The appointment is on a rolling contract with no fixed expiry." : "";
        const age = contract?.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(contract.dateOfBirth)
          ? year - Number(contract.dateOfBirth.slice(0, 4))
            - Number(event.publishedOn.slice(5) < contract.dateOfBirth.slice(5))
          : null;
        const profile = [
          age && age >= 18 && age <= 100 ? `${person} was ${age} at the time of the appointment.` : "",
          contract?.country && contract.country !== "Unknown" ? `He is from ${contract.country}.` : "",
        ].filter(Boolean).join(" ");
        const background = [
          profile,
          previousRole ? `His route to the job included a spell at ${teamName(previousRole.teamId!)} as ${previousRole.roles.map(role => role.replaceAll("_", " ")).join(" and ")}, a post he took up in ${previousRole.season}.` : "",
          titles.length ? `His head-coaching record includes IPL titles in ${titles.map(review => review.season).join(", ")}.`
            : previousReview ? `In his most recent season reviewed as head coach, ${teamName(previousReview.teamId)} finished No. ${previousReview.finalPosition} in ${previousReview.season}.` : "",
        ].filter(Boolean).join(" ");
        const campaign = lastCampaign?.championTeamId === event.teamId ? `${person} inherits the defending champions, so the first test is how the side handles a title defence.`
          : lastCampaign?.runnerUpTeamId === event.teamId ? `The club reached the ${lastCampaign.season} final. The new coach inherits a side that has already come within one win of the title.`
            : position ? `The club finished No. ${position} in ${lastCampaign?.season}${standing ? ` with ${standing.won} wins from ${standing.played} league matches` : ""}. That campaign gives ${person} a starting point for deciding which parts of the setup to keep.`
              : "";
        const support = event.appointmentContext?.supportStaff ?? Object.values(staff.contracts)
          .filter(member => member.staffId !== event.staffId && member.teamId === event.teamId
            && member.status === "contracted" && member.joinedOn
            && (/^season:\d{4}:career-start$/.test(member.joinedOn)
              ? Number(member.joinedOn.split(":")[1]) <= year : member.joinedOn <= event.publishedOn))
          .map(member => ({ name: member.fullName, roles: member.roles ?? [] }));
        const list = new Intl.ListFormat("en-GB");
        const leadership = support.filter(member => member.roles.some(role => role === "assistant_coach" || role === "mentor"));
        const specialists = support.filter(member => !leadership.includes(member) && member.roles.length && !member.roles.includes("head_coach"));
        const describe = (members: typeof support) => list.format(members.map(member =>
          `${member.name} (${list.format(member.roles.map(role => role.replaceAll("_", " ")))})`));
        const sharedRoles = event.appointmentContext?.additionalRoles ?? [];
        const backroom = [
          leadership.length ? `In the backroom, ${person} can draw on ${describe(leadership)} as he settles in.` : "",
          specialists.length ? `${leadership.length ? "Alongside them, the" : "The"} specialist group includes ${describe(specialists)}, giving him coaches to share the work of preparing the squad.` : "",
          sharedRoles.length ? `The new head coach will also cover ${list.format(sharedRoles.map(role => role.replaceAll("_", " ")))}, giving him a direct hand in that part of preparation.` : "",
        ].filter(Boolean).join(" ");
        const sameDayHires = (staff.employmentHistory ?? []).filter(entry => entry.teamId === event.teamId
          && entry.staffId !== event.staffId && entry.kind === "appointed" && entry.effectiveOn === event.publishedOn);
        const coachMove = events.find(move => move.kind === "staff_poached" && move.staffId === event.staffId
          && move.teamId === event.teamId && move.publishedOn === event.publishedOn);
        const familiarHires = coachMove?.sourceTeamId ? events.filter(move => move.kind === "staff_poached"
          && move.staffId !== event.staffId && move.teamId === event.teamId
          && move.sourceTeamId === coachMove.sourceTeamId && move.publishedOn === event.publishedOn) : [];
        const recruitment = familiarHires.length
          ? `${list.format(familiarHires.map(move => name(move.staffId)))} also moved from ${teamName(coachMove!.sourceTeamId!)} on the day of the appointment, giving ${person} familiar colleagues in the new setup.`
          : sameDayHires.length
            ? `The club also appointed ${list.format(sameDayHires.map(entry => name(entry.staffId)))} on the same day. For ${person}, that means settling in alongside other new arrivals as well as getting to know the staff already in place.`
            : "";
        const clubReview = (staff.performanceReviews ?? []).find(review => review.teamId === event.teamId
          && review.season === lastCampaign?.season);
        const departments = clubReview ? Object.entries(clubReview.departments ?? {}).sort(([, a], [, b]) =>
          (b.actualRank - b.expectedRank) - (a.actualRank - a.expectedRank)) : [];
        const [department, gap] = departments[0] ?? [];
        const priorityWork = gap && gap.actualRank > gap.expectedRank
          ? `${department[0].toUpperCase()}${department.slice(1)} gives the new staff a concrete area to address. The board reviewed that unit at No. ${gap.actualRank} last season against an expectation of No. ${gap.expectedRank}.`
          : clubReview ? `The previous review gives the staff a benchmark. The board had targeted a top-${clubReview.expectedPosition} league finish in ${clubReview.season}.` : "";
        const outlook = [
          "The first indication of his approach will come when the squad settles on its opening XI and the roles around it.",
          "His first decisions will be about how the coaching group divides its work and what the players are asked to change in training.",
          "Preseason gives the new coach time to assess the squad before asking players to settle into their match-day roles.",
        ][variant];
        const quote = clubLeadershipComment(event.teamId, true);
        const paragraph = (...sentences: string[]) => sentences.filter(Boolean).join(" ");
        const introduction = paragraph(opening, terms, variant === 1 ? "" : campaign);
        const coachingBackground = paragraph(background, variant === 1 ? campaign : "");
        const staffStory = paragraph(backroom, recruitment);
        const closing = paragraph(
          priorityWork,
          `The club set out what it wants from the appointment. ${quote}`,
          outlook,
        );
        content = [introduction, coachingBackground, staffStory, closing].filter(Boolean).join("\n\n");
        priority = 80;
        duration = 21;
        break;
      }
      case "head_coach_sacked":
        title = `${club} dismiss ${person}`;
        subheading = "The franchise has confirmed a head-coach change.";
        content = `${club} have dismissed ${person} as head coach following a review of the team's performance.`;
        priority = 85;
        duration = 21;
        break;
      case "head_coach_vacancy": {
        const interim = event.staffId ? `${person} takes interim charge` : "a permanent replacement is sought";
        title = dismissal ? `${club} dismiss ${name(dismissal.staffId)}; ${interim}`
          : event.staffId ? `${club} name ${person} interim head coach` : `${club} open head-coach search`;
        subheading = "The franchise is recruiting a permanent head coach.";
        content = `${dismissal ? `${club} have dismissed ${name(dismissal.staffId)}. ` : ""}${event.staffId
          ? `${person} will oversee the team while ${club} search for a permanent head coach.`
          : `${club} are searching for a permanent head coach. No interim appointment has been confirmed.`}`;
        priority = dismissal ? 85 : 60;
        break;
      }
      default:
        return [];
    }
    if (departure) {
      const coach = name(departure.staffId);
      const year = Number(departure.publishedOn.slice(0, 4));
      const reviews = (staff.performanceReviews ?? []).filter(review => review.teamId === event.teamId
        && review.headCoachStaffId === departure.staffId && review.season <= year);
      const latest = reviews.find(review => review.season === year);
      const history = (staff.employmentHistory ?? []).filter(record => record.staffId === departure.staffId
        && record.teamId === event.teamId && record.effectiveOn <= departure.publishedOn)
        .sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn));
      const lastExit = history.findLastIndex(record => record.effectiveOn < departure.publishedOn
        && (record.kind === "released" || record.kind === "contract_expired"));
      const appointment = history.slice(lastExit + 1).find(record => record.kind === "appointed" && record.roles.includes("head_coach"));
      const contract = departure.staffId ? staff.contracts[departure.staffId] : undefined;
      const seededContract = contract?.staffSlug ? getStaffContractSeed(contract.staffSlug) : null;
      const seed = seededContract?.teamId === event.teamId && seededContract.role === "head_coach" ? seededContract : null;
      const firstReviewedSeason = reviews.length ? Math.min(...reviews.map(review => review.season)) : undefined;
      const start = appointment?.season ?? departure.dismissalContext?.startSeason
        ?? (lastExit === -1 ? seed?.appointmentYear : undefined) ?? firstReviewedSeason;
      const end = departure.dismissalContext?.endSeason;
      const variant = departure.id.split("").reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3;
      const finish = latest && `finished No. ${latest.finalPosition} in the league`;
      const missedTarget = latest && latest.finalPosition > latest.expectedPosition;
      title = dismissal && event.staffId ? `${club} dismiss ${coach} and name ${person} interim head coach` : [
        latest ? `${club} dismiss ${coach} after season review` : `${club} dismiss ${coach} as head coach`,
        `${coach} departs as ${club} turn to a new head coach`,
        `${club} end ${coach}'s spell in charge`,
      ][variant];
      subheading = missedTarget
        ? `A No. ${latest.finalPosition} finish against a top-${latest.expectedPosition} target brings ${coach}'s tenure to a close.`
        : end && end > year ? `The coaching change comes with ${coach}'s deal due to run through ${end}.`
          : `${club} open a search for a successor after dismissing ${coach}.`;
      const opening = latest ? [
        `${club} have dismissed ${coach} as head coach following their end-of-season review.`,
        `The ${year} campaign was ${coach}'s last in charge of ${club}, who have dismissed him as head coach.`,
        `${coach}'s spell as head coach of ${club} has ended after the franchise reviewed its ${year} campaign.`,
      ][variant] : `${club} have dismissed ${coach} as head coach.`;
      const terms = [
        start ? (start === firstReviewedSeason && !appointment && !departure.dismissalContext && !seed
          ? `${coach} was already in charge by the ${start} season, the earliest campaign in his club review record.`
          : `${coach} took charge ahead of the ${start} campaign.`) : "",
        end ? `His contract was due to expire after the ${end} season.`
          : end === null ? "He was on a rolling contract with no fixed expiry."
            : seed?.contractEndYear ? `His original deal was due to expire after the ${seed.contractEndYear} season. The expiry of the deal in force at his dismissal is unavailable in the club's records.`
              : "The expiry of the contract in force at his dismissal is unavailable in the club's records.",
      ].filter(Boolean).join(" ");
      const reviewedYears = new Set(reviews.map(review => review.season));
      const tenure = seasons.filter(season => season.season <= year
        && (start ? season.season >= start : reviewedYears.has(season.season)));
      const titles = tenure.filter(season => season.championTeamId === event.teamId).map(season => season.season);
      const finals = tenure.filter(season => season.runnerUpTeamId === event.teamId).map(season => season.season);
      const playoffYears = tenure.filter(season => season.teamOutcomes?.[event.teamId]?.playoffOutcome
        || season.championTeamId === event.teamId || season.runnerUpTeamId === event.teamId);
      const priorReviews = reviews.filter(review => review.season < year && (!start || review.season >= start)).sort((a, b) => a.season - b.season);
      const trajectory = priorReviews.map(review => `No. ${review.finalPosition} in ${review.season}`);
      const standing = tenure.find(season => season.season === year)?.standings?.find(row => row.teamId === event.teamId);
      const record = [
        playoffYears.length ? `The club reached the playoffs in ${playoffYears.map(season => season.season).join(", ")} during his spell.` : "",
        titles.length ? `${club} won the IPL under ${coach} in ${titles.join(", ")}.` : "",
        finals.length ? `They finished runners-up in ${finals.join(", ")}.` : "",
        trajectory.length ? `The board's previous reviews recorded ${new Intl.ListFormat("en-GB").format(trajectory)}.` : "",
      ].filter(Boolean).join(" ");

      const verdict = latest ? [
        `In ${year}, ${club} ${finish}.`,
        missedTarget ? `The board had set a top-${latest.expectedPosition} target, leaving a gap of ${latest.finalPosition - latest.expectedPosition} ${latest.finalPosition - latest.expectedPosition === 1 ? "place" : "places"} at the close of the league stage.` : "",
        standing ? `They won ${standing.won} of ${standing.played} league matches and finished with ${standing.points} points.` : "",
        latest.assistantDismissals?.length ? "The review also led to changes among his assistants, leaving the incoming coach with staff decisions of their own." : "",
      ].filter(Boolean).join(" ") : "";
      const marketNames = Object.values(staff.contracts)
        .filter(candidate => candidate.staffId !== departure.staffId
          && (candidate.status === "free_agent" || candidate.teamId === event.teamId)
          && (candidate.roleRatings?.head_coach ?? 0) >= 72)
        .sort((a, b) => (b.roleRatings?.head_coach ?? 0) - (a.roleRatings?.head_coach ?? 0)
          || (b.reputation ?? 0) - (a.reputation ?? 0) || a.fullName.localeCompare(b.fullName))
        .slice(0, 3).map(candidate => candidate.fullName);
      const savedCandidates = departure.dismissalContext?.candidates ?? [];
      const [favourite, ...alternatives] = savedCandidates.length ? savedCandidates : marketNames;
      const interim = dismissal && event.staffId ? `${person} will oversee the side on an interim basis.` : "";
      const search = favourite
        ? `${savedCandidates.length ? "At the time of the dismissal" : "On the current coaching market"}, ${favourite} looks the favourite on paper${alternatives.length ? `, with ${alternatives.join(" and ")} also worth a look` : ""}.`
        : `${club} will now look for a permanent head coach${missedTarget ? " who can bring the side closer to the board's league target" : " to lead preparations for the next campaign"}.`;
      content = [`${opening} ${terms}`.trim(), ...(variant === 1 ? [verdict, record] : [record, verdict]), clubLeadershipComment(event.teamId, false), [interim, search].filter(Boolean).join(" ")].filter(Boolean).join("\n\n");
      duration = 21;
    }

    if (event.kind === "staff_poached") {
      content += `\n\n${clubLeadershipComment(event.teamId, true)}`;
    }
    let expiresAt = newsWindowEnd(event.publishedOn, duration);
    // A vacancy stops being current when an appointment is confirmed.
    if (event.kind === "head_coach_vacancy") {
      const appointment = events.filter((candidate) => candidate.teamId === event.teamId
        && candidate.kind === "head_coach_appointed" && candidate.publishedOn >= event.publishedOn)
        .sort((a, b) => a.publishedOn.localeCompare(b.publishedOn))[0];
      if (appointment) expiresAt = [expiresAt, addNewsDays(appointment.publishedOn, -1)].sort()[0];
    }
    return [{
      id: event.id, title, subheading, content,
      category: event.teamId === userTeamId ? "user_team" as const : "transfers_auctions" as const,
      tag: event.kind === "staff_retired" ? "Staff Retirement" : "Staff Market",
      publishedAt: event.publishedOn, expiresAt, priority,
      teamId: event.teamId, associatedEntityIds: { teamId: event.teamId },
      author: "IPL News Desk", readTime: departure || event.kind === "head_coach_appointed" ? "2 min read" : "1 min read", isBreaking: priority >= 80,
    }];
  });
}

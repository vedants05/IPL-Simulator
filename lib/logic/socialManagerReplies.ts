import { addDaysToDateKey } from './careerCalendar';
import { conversationFact, type SocialConversationEvidence } from './socialConversationEvidence';
import { isManagerSocialEntry, type PublishedSocialPost } from './socialPublication';
import { normalizeReplyText, type ReplyAspect, type ReplyInterpretation, type ReplyPoint } from './socialReplyInterpretation';
import { socialAuthorClub, socialAuthorName, socialMatchReplyAuthors } from './socialVoices';

type Platform = PublishedSocialPost['platform'];
type Angle = 'positive' | 'critical' | 'debate';
type TopicWriting = Record<Angle, readonly [string, string, string]>;

// Each voice takes a different position or follows up on a different part of the cricket argument.
const topicWriting: Record<ReplyAspect, TopicWriting> = {
  result: {
    positive: ['Two points I’ll happily take.', 'That’s the kind of result you want to build on. There’s a bit of belief in the side after a night like that.', 'Still buzzing after that one 🙌'],
    critical: ['Hard one to sit through.', 'The result stings. I’d like to see which parts of that performance carry into the next game before deciding how big a problem it is.', 'That one hurt.'],
    debate: ['Fair result and a fair assessment aren’t always the same thing.', 'How we played and what the table says are two separate arguments. I’m more interested in what we can repeat next game.', 'I need a day before I can be sensible about that match.'],
  },
  batting: {
    positive: ['You still have to hit them. Full credit for that.', 'I’m with you on the batting. Runs are one part of it. Getting them at a pace that lets the other end settle can change how the whole innings goes.', 'Loved watching that knock 👏'],
    critical: ['I wanted a bit more from the batting too.', 'If we’re judging the batting, I’d look at how much pressure was already on that end. It changes how much responsibility I’d put on one innings.', 'A hard watch with the bat.'],
    debate: ['Depends how much you value tempo against keeping a wicket in hand.', 'I can see both sides. I’d judge what the innings actually left the other batters to do. That tells me more than a strike rate in isolation.', 'The batting debate is going to run until the next game.'],
  },
  bowling: {
    positive: ['Glad someone’s giving the bowling its due.', 'Worth crediting the spell on its own. Four overs facing a set batter and four with a fresh pair in are very different jobs.', 'Proper spell that 👏'],
    critical: ['I wanted the bowling to ask a few more questions.', 'I’d look at the plans alongside the figures. An expensive over can happen. It matters whether the next ball gives the batter the same option.', 'Feel for the bowlers on days like that.'],
    debate: ['Figures only tell me so much about a spell.', 'I’d weigh who was on strike and what overs were left before judging the spell. The same figures can come from very different assignments.', 'Fair to give the spell another watch.'],
  },
  fielding: {
    positive: ['The fielding deserves its own bit of credit.', 'A sharp field makes a difference between chances too. The singles a side cuts off can change who gets to face the next over.', 'Love seeing the fielders get their flowers 🙌'],
    critical: ['Felt like the fielding was giving them an out.', 'I wouldn’t blame every run on the field. I do think the field setting and how well it was defended deserve a closer look.', 'The fielding gave me no peace today.'],
    debate: ['Hard to judge a field change without seeing where everyone was.', 'I can see why you noticed the field. I’d want to check the actual positions before tying the whole passage to a single change.', 'It always looks different watching it back.'],
  },
  battingOrder: {
    positive: ['That role does make sense to me.', 'I can see the batting order working that way. It helps if the next batter already knows whether the job is to rebuild or keep the tempo up.', 'I’d be happy to see that batting order again.'],
    critical: ['I’m still unconvinced by that spot in the order.', 'The order is worth questioning. I’d start with which batter you want walking in if an opener falls early, then work forward from there.', 'I keep wanting them to try a different order.'],
    debate: ['Who takes the other spot if we move one up?', 'It comes down to what job the next batter is being given. Coming in at 15/1 and at 75/1 can make the same position look like two different roles.', 'I could see the batting order going either way.'],
  },
  bowlingAssignment: {
    positive: ['I can see the case for trusting that over to him.', 'The assignment makes sense to me if it leaves enough options for the next over as well. It’s hard to judge those choices individually.', 'Big over to take on. Respect.'],
    critical: ['I was looking at the bowling changes too.', 'There’s a fair question about which overs were held back. Once you commit a bowler earlier, it can narrow what’s possible at the end.', 'I was nervous about that bowling call too.'],
    debate: ['It depends what the other end had left.', 'I’m open to changing that over. I’d want to see how the other three overs at the end line up before calling it a clear improvement.', 'Those last few overs always split opinion.'],
  },
  selection: {
    positive: ['That’s a team sheet I can get behind.', 'I like the selection if everyone has a clear job. The places I worry about are the ones where three players are all covering the same role.', 'Happy with that XI 🙌'],
    critical: ['I had questions about the XI as well.', 'I’m open to a change in the XI. I’d want to know which role we’re trying to improve so we can compare the replacement on a fair basis.', 'Hope they look at the combination next game.'],
    debate: ['Depends who you’d bring in for that role.', 'I’d judge the replacement and the player already in the side against the same job. That’s where this selection debate gets interesting.', 'Everyone has a different XI in the group chat.'],
  },
  captaincy: {
    positive: ['The captain deserves a bit of credit for the call.', 'I like giving the captain credit for the decision itself. The outcome can flatter a call, but being willing to make it still counts for something.', 'Captain gets some love today 👏'],
    critical: ['The captaincy is fair game after that.', 'I’m happy to question the captaincy. I’d start with the options available at the time. That’s a more useful argument than judging the call from the result alone.', 'I wanted a different call there too.'],
    debate: ['Think this is one where the captain’s options matter.', 'I’d want to talk through the alternatives before pinning that on the captain. Sometimes a better-looking call has a cost two overs later.', 'Knew that call would divide the comments.'],
  },
  rain: {
    positive: ['A revised chase is its own pressure. Credit for handling it.', 'A rain break can change what counts as a good start. I thought the more interesting part was how the chase had to be approached after the reset.', 'Rain or no rain, that was tense.'],
    critical: ['Hard to follow a chase when the target keeps moving.', 'My frustration was trying to keep track of the revised equation. The number of balls left matters just as much as the new target.', 'I spent the whole break watching for an update.'],
    debate: ['I’d check the revised target and overs together.', 'I’d start with the revised score and overs from this particular game. The old target tells you very little about the pressure once there’s an adjustment.', 'That chase had me doing maths in the comments.'],
  },
  superOver: {
    positive: ['Six balls felt like six hours. Credit for keeping it together.', 'That’s one situation where I give a lot of credit just for committing to a plan before the first ball. There’s almost no room to adjust after it.', 'Still catching my breath 😅'],
    critical: ['I’d have gone with a different match-up for the Super Over.', 'I’m sympathetic to questioning the Super Over picks. I’d start with who was likely to bowl to them and pick the batting pair for those six balls.', 'I can’t watch another one of those this week.'],
    debate: ['My pick changes if the opposition go with spin.', 'I’d make the Super Over call around the likely bowler. Who you trust to start against pace can be different from who you want against spin.', 'Everyone’s got their own Super Over pair now.'],
  },
  trade: {
    positive: ['I can see a cricket reason to like the fit.', 'I can see the attraction. The first test for me is whether the player gives them a role they can fill straight away.', 'I’d be interested to see that new combination.'],
    critical: ['A big name still has to fix an actual problem.', 'The fit bothers me more than the name. A good trade should leave the club able to cover what it gives up as well as what it gets.', 'I’d need to see the whole exchange first.'],
    debate: ['Depends what’s going the other way.', 'I’d start by comparing the incoming player’s likely job with the role the other club is losing. The name alone is only half the discussion.', 'Waiting to see what the whole deal looks like 👀'],
  },
  auction: {
    positive: ['If they bought him to start, I can see the value.', 'I’m fine with paying up for a role the team expects to use every game. That’s a different purchase from spending the same amount on cover.', 'Can’t wait to see where he fits in.'],
    critical: ['I’d want to know what that leaves in the purse.', 'I have the same worry about the price. It matters what other roles are still open and whether there’s enough left to fill them.', 'Auction prices always make me wince a little.'],
    debate: ['What’s left in the purse matters as much as the fee.', 'The price only really makes sense alongside the slots the club had open. I’d look at which of those it can still cover after the bid.', 'I want to see the full squad before calling it.'],
  },
  retention: {
    positive: ['I’d pay for a role we know we can trust.', 'There’s a case for paying to keep a known starter when the same role could cost just as much at the auction.', 'Happy to see some continuity in this squad.'],
    critical: ['Expensive to keep someone without a clear starting spot.', 'If the salary is the sticking point, I’d compare it with the likely cost of replacing the role. That’s the part that could make this release a mistake.', 'These retention calls get harder every year.'],
    debate: ['Only works if there’s a realistic replacement in the pool.', 'I’d weigh the salary alongside how hard it would be to find an equivalent. Some players look expensive right up until the replacement goes under the hammer.', 'I keep changing my mind on that retention.'],
  },
  coaching: {
    positive: ['I like the direction. Now give the staff time to work.', 'The appointment appeals to me if the duties around the head coach are clear. A settled support group can make it easier to change how the XI plays.', 'Really hope this works out for the coaching group.'],
    critical: ['I’m still waiting to see what changes in the cricket.', 'If the club expects a different style of play, I’d like to see what jobs the assistants have and where the head coach will have room to make changes.', 'The next few games will tell us a lot.'],
    debate: ['I’m watching the rest of the coaching appointments too.', 'The make-up of the staff will tell us a fair bit. Who handles selection, bowling plans and development can matter as much as the headline hire.', 'I’m curious who ends up working alongside them.'],
  },
  availability: {
    positive: ['Good to leave room for a proper return.', 'I’d rather give the staff enough time to manage the return and work out the cover in the meantime. A rushed comeback doesn’t guarantee a stronger side.', 'Wishing them a smooth return ❤️'],
    critical: ['The cover is what worries me while they’re out.', 'It’s the missing role I’m worried about. An available player on paper doesn’t necessarily give the side the same options in an XI.', 'Gutted they’re missing time.'],
    debate: ['I’ll wait for the next availability update.', 'I’d make a separate plan for cover and leave the actual return date to the next proper update. I don’t think it’s fair to infer fitness from a gap in the schedule.', 'Hope we get a clear update soon.'],
  },
  retirement: {
    positive: ['That’s a career worth taking a moment for.', 'I’ll miss seeing that name on a team sheet. There are players you remember by how a side felt with them in it as much as by their numbers.', 'Thank you for all of it ❤️'],
    critical: ['I wish we’d got to see a bit more before the goodbye.', 'I get why people want another season. It’s still the player’s decision, and I’d rather remember what they brought to the side than argue over the timing.', 'It’s going to feel strange without them.'],
    debate: ['The bit you remember depends when you started watching.', 'Everyone will remember a different part of that career. I’m always interested in which match made someone start following the player in the first place.', 'So many good memories in these comments.'],
  },
  record: {
    positive: ['That one belongs on the honours page.', 'It’s good to stop and give an award its due. Sustaining that level is a different achievement from having one memorable game.', 'What a moment. Well earned 👏'],
    critical: ['I can see the case for looking beyond the award.', 'I’d compare the people in contention on the same terms. An award can recognise one contribution while leaving another perfectly good case to discuss.', 'Someone was always going to feel hard done by.'],
    debate: ['I can see why people are arguing about the shortlist.', 'The conversation depends on what we’re rewarding. Volume, consistency and the value of the role can all point to different names.', 'This is a proper debate every season.'],
  },
  supporters: {
    positive: ['Always behind the side 🙌', 'Appreciate hearing that. It’s easy to enjoy the good days. People remember when they’re acknowledged for sticking around through a run of bad ones too.', 'Same again next game 🙌'],
    critical: ['We’re still here. We’re allowed to be frustrated too.', 'I get wanting the stands louder. A bad run weighs on the people watching as well. Give us something to get behind and you’ll hear it.', 'Still backing the side. A bit hard to hear that, though.'],
    debate: ['The support and the frustration can both be real.', 'There’s a difference between a quiet spell in the stands and supporters giving up on the team. I’d be careful about reading one as the other.', 'We all want the same thing from this team.'],
  },
  general: {
    positive: ['I can see what you liked about it.', 'I’m with you on that part of the discussion.', 'Fair point 🙌'],
    critical: ['That’s a fair concern.', 'I can see why you read it that way. I’m still working out where I land on it.', 'I felt that too.'],
    debate: ['I read that part differently.', 'I think we’re giving different things more weight here.', 'I can see both sides.'],
  },
};

const platformIndex: Record<Platform, 0 | 1 | 2> = { x: 0, reddit: 1, instagram: 2 };

const detailedReactions: readonly {
  aspect: ReplyAspect; pattern: RegExp; angle?: Angle; writing: readonly (readonly [string, string, string])[];
}[] = [
  { aspect: 'trade', pattern: /\b(?:batting depth|wicketkeeper|overseas slot|keeper cover)\b/, writing: [
    ["How many spots does that solve once you count who goes out?","I'd put the incoming player in a hypothetical XI and look at which job the outgoing player used to cover. If the trade creates another hole, the bench matters as much as the headline.","I want to see the full XI after this 👀"],
    ["I like a trade better when I can name who does both jobs afterwards.","A squad can have three options in one role and still need the player it’s giving up. I'd check how many can be picked together before calling it surplus.","The combination is the interesting part for me."],
  ] },
  { aspect: 'bowlingAssignment', pattern: /\b(?:last over|19th over|final over|death)\b/, writing: [
    ["I'd set the last two overs together. Picking one changes the other.","If we're changing the last over, I'd check which bowler that leaves for the nineteenth. A better match-up at the end can come at a cost one over earlier.","The last two overs are a package for me."],
    ["Who was likely to be on strike? That would change my call.","I’d want the expected striker and the available overs before settling it. A bowler I trust to a right-hander may give a left-hander exactly the angle they want.","I'd want to see the match-up before calling it."],
  ] },
  { aspect: 'retention', pattern: /\b(?:youngster|development|potential|regressed)\b/, writing: [
    ["I’d ask what the role is next year. Keeping a prospect on the bench only gets you so far.","I’d separate a player who had few chances from one who had a run in a settled role. It’s easier to judge whether keeping them makes sense in the second case.","I’d like to know what opportunity they’ll get next season."],
    ["I'd put the next season’s plan ahead of the age on the screen.","Are they part of the likely XI or at least first cover? That would carry more weight for me than a big prediction about how good they might become.","I hope there's a plan to give them a proper run."],
  ] },
  { aspect: 'batting', pattern: /\b(?:strike rate|tempo|too slow|ate up|balls faced|stalled|slowed)\b/, writing: [
    ['I’d look at when the innings slowed. A quiet over after a wicket and a quiet over with two set batters feel different.', 'The tempo is worth pulling apart by phase. I’m less bothered by a few dots just after a wicket than I am by two set batters leaving everything to the last four overs.', 'The pace of that innings was what stood out to me too.'],
    ['I’d put the strike rate next to the chase equation before judging it.', 'I’d want the team’s scoring rate at the point in question. An innings can look slow next to a highlight reel and still leave the next batter a very manageable game.', 'I want to watch the middle overs back. Those are the ones I keep thinking about.'],
  ] },
  { aspect: 'batting', pattern: /\b(?:century|hundred|103 off 48|three figures)\b/, angle: 'positive', writing: [
    ['You can watch the highlights and still miss how long that pressure was on the bowlers.', 'With a hundred I always look for the overs where the batter had to keep turning over the strike. Those quieter parts often explain how they got enough time to do the damage.', 'Seeing a batter get to three figures never gets old 👏'],
    ['A hundred in a T20 is some shift to put in.', 'The number stands on its own. What I’d watch back is when the hitter was able to change gears without losing the other end entirely.', 'Hope they post the full innings. The clips only tell half of it.'],
  ] },
  { aspect: 'bowling', pattern: /\b(?:economy|expensive|runs per over|went for|conceded)\b/, writing: [
    ['Would split that spell by over. One over can make the other three disappear from the figures.', 'I’d check which overs made up that economy rate. Facing two set hitters at the end is a different job from having the new ball and a slip.', 'Those bowling figures make more sense when you see who was on strike.'],
    ['The boundary balls tell you more than the economy number alone.', 'I’d want to see whether there was a repeatable miss in the expensive overs. That would concern me more than someone hitting a couple of pretty decent deliveries out of the ground.', 'The same figures can look quite different when you watch the actual spell.'],
  ] },
  { aspect: 'fielding', pattern: /\b(?:catch|catches|sitter|misfield)\b/, angle: 'critical', writing: [
    ['It changes everything when the batter gets another go.', 'Giving a set batter another chance is frustrating. I’d want to see how quickly the bowler could get back to the plan after it happened.', 'Those missed chances stick with you 😬'],
    ['A wicket from that chance would have given the captain options.', 'I can see why that chance is the one you remember. A wicket then changes the match-up for the next over, even if nobody can say exactly how the innings would have ended.', 'That was the fielding moment I kept thinking about too.'],
  ] },
  { aspect: 'trade', pattern: /\b(?:rumou?r|linked|interest|talks|reports|approach)\b/, writing: [
    ['I’m curious who the other club would actually ask for.', 'I can believe the interest. Deciding whether it becomes a deal depends on what the other side can use, especially if it’s giving up a starter.', 'Keeping an eye on this one 👀'],
    ['Sounds like the kind of link that sticks around until there’s a concrete offer.', 'There’s a long way from two squads looking like a fit on paper to either club putting a player in an offer. The return is the part I’d wait to see.', 'I’ll get excited when there are names going the other way.'],
  ] },
  { aspect: 'auction', pattern: /\b(?:price|fee|crore|purse|steal|overpay|bargain|cheap)\b/, writing: [
    ['I’d judge the fee against what that role was going for in the room.', 'The price makes more sense with the other sales next to it. A bare number leaves out how many clubs still needed the same thing by the time the player came up.', 'The price got my attention too 👀'],
    ['If they’ve bought an every-game starter, the price looks different.', 'It depends how often they’ll actually be able to pick the player. I’d judge the bid against a full season of use and a part-season role very differently.', 'Now I want to see what the first XI looks like.'],
  ] },
  { aspect: 'retention', pattern: /\b(?:salary|price|expensive|cost|wages|fee|money)\b/, writing: [
    ['The hard bit is finding the same role for less.', 'The salary argument makes sense if a comparable replacement is likely to be available. Otherwise you can save money at retention and spend all of it chasing that role again.', 'The fee is one of the reasons I keep going back and forth on this.'],
    ['I keep coming back to how many matches they’d actually start.', 'I’d put the contract next to the projected XI. Keeping a player as cover can still make sense, but the price has to leave enough room to buy the starter.', 'This is where I wish we already knew what the auction pool looked like.'],
  ] },
  { aspect: 'coaching', pattern: /\b(?:sack|sacked|dismissed|left his role|fired|replacement)\b/, writing: [
    ['The next appointment will tell us what the club thinks went wrong.', 'If the club sees this as a reset, the head coach is only part of it. I’m watching who stays on the staff and who gets a say in building the next squad.', 'Curious who they trust with the next season now.'],
    ['Big decision. I’d like to see a clear plan for the handover.', 'I’d judge the timing by what the club has to decide next. A change before retention can have a very different effect from one after the squad is settled.', 'Feels like there’s still more to come on this one.'],
  ] },
  { aspect: 'availability', pattern: /\b(?:injur\w*|rehab\w*|recovery|fitness|fit again)\b/, writing: [
    ['Hope the recovery goes well. The XI can wait.', 'I’d plan around the absence until there’s a reliable update. Being fit enough to train and being ready for the full role are different stages.', 'Hope the recovery goes smoothly ❤️'],
    ['Cover the role first, give the player time.', 'I’d give the stand-in a defined role. It keeps the team from having to make another change every time there’s a little movement in the recovery timeline.', 'Good luck with the rehab. That wait is hard.'],
  ] },
  { aspect: 'record', pattern: /\b(?:orange cap|purple cap|emerging player|mvp)\b/, writing: [
    ['The season is a long time to keep turning up with that level of output.', 'I’d look at the season in blocks. The run or wicket total comes first, but consistency across different conditions is often the reason the winner stayed near the top.', 'That is a long season’s work in one photo 👏'],
    ['That award has a way of making people forget the equally good months the runner-up had.', 'I can see why there’s a debate. The award recognises the winner, and you can still make a thoughtful case for whoever had a different role and pushed them closest.', 'It was fun following that race all season.'],
  ] },
];

function selectionReply(point: ReplyPoint, platform: Platform, angle: Angle, variation: number) {
  const person = point.subject?.name;
  const other = point.otherSubject?.name;
  const position = point.position === 1 || point.position === 2 ? 'as an opener' : point.position ? `at No. ${point.position}` : 'in that spot';
  const reddit = platform === 'reddit';
  const qualified = angle === 'debate';
  switch (point.action) {
    case 'keep': return person ? [
      qualified ? `I’d give ${person} another game too, as long as there’s a clear job to do.` : `I’d stick with ${person} for now as well.`,
      reddit ? `I’d keep ${person} in for the next one too. It’s easier to compare performances once someone gets a run in the same role.` : `I’m fine with giving ${person} another game.`,
      qualified ? `Keeping ${person} is fine by me. I’d review the job they’re being given first.` : `Agreed on keeping ${person} in the side.`,
    ][variation % 3] : 'I’d give the selection another game before changing it.';
    case 'drop': return person
      ? qualified ? `I’m slower to leave ${person} out. Who do you trust to do that job instead?` : `I’d look at giving someone else ${person}’s spot. The replacement still has to cover the same role.`
      : topicWriting.selection.critical[platformIndex[platform]];
    case 'pick': return person
      ? qualified ? `I’d consider ${person}. I’d want to see whose spot that changes first.` : `${person} deserves a look in that XI.`
      : topicWriting.selection.debate[platformIndex[platform]];
    case 'batAt': {
      if (!person) return topicWriting.battingOrder.debate[platformIndex[platform]];
      const change = `${person} ${position}`;
      if (reddit) return [
        `I can see ${change}. I’d also check who comes in next if an early wicket changes the plan.`,
        `I’d try ${change}. Give the order a couple of goes in different match situations and see where it puts pressure on the other batters.`,
        `I’m open to ${change}. It depends who it pushes out of their usual spot and how much you lose by moving them.`,
      ][variation % 3];
      return [
        qualified ? `${change} makes sense if the next spot is covered too.` : `I’d give ${person} a game ${position}.`,
        `I’d like to see what ${change} does to the rest of the order.`,
        platform === 'instagram' ? `I’d give ${change} a go 🙌` : `${change}? I’d try it for a couple of games.`,
      ][variation % 3];
    }
    case 'bowl': return person ? `I’d give ${person} that over a look. ${reddit ? 'I’d map out who’s left for the finish before committing, though.' : 'Depends who’s left at the other end.'}` : topicWriting.bowlingAssignment.debate[platformIndex[platform]];
    case 'avoidBowling': return person ? `I’d look at a different bowling assignment for ${person} too.${reddit ? ' Even switching one over can change what the captain has available at the end.' : ''}` : topicWriting.bowlingAssignment.critical[platformIndex[platform]];
    case 'sign': return person ? `${person}${other ? ` over ${other}` : ''} is an interesting shout. I’d check what signing them leaves for the other slots.` : topicWriting.trade.debate[platformIndex[platform]];
    case 'keepContract': return person ? `I’d keep ${person} if that’s still a starting role. Replacing it could cost as much at auction.` : topicWriting.retention.positive[platformIndex[platform]];
    case 'release': return person ? `I’d weigh what releasing ${person} frees up against the cost of a replacement.` : topicWriting.retention.critical[platformIndex[platform]];
    default: return undefined;
  }
}

function seed(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function unanswered(point: ReplyPoint, platform: Platform) {
  if (point.factQuestion === 'return') return 'I’m waiting for a return date too. This update doesn’t give one.';
  if (point.factQuestion === 'fee') return 'Has either side put an actual figure on it? I haven’t seen one in this update.';
  if (point.factQuestion === 'tradeStatus') return 'I’d wait for a club announcement before taking that as done.';
  if (point.factQuestion) return undefined;
  if (/\bwhy\b/i.test(point.text) && ['captaincy', 'fielding', 'bowlingAssignment', 'selection'].includes(point.aspect)) {
    return platform === 'reddit' ? 'I wondered about that decision too. I haven’t seen an explanation from the people who made it.' : 'I wondered that too. Haven’t seen them explain it.';
  }
  return undefined;
}

const accountableSpeakerTags = new Set(['CaptainsCorner', 'PlayersView', 'Dugout', 'CoachingRoom', 'Recovery', 'Farewell']);

function originalSpeakerReply(root: PublishedSocialPost, parent: PublishedSocialPost, point: ReplyPoint, score: number) {
  if (parent.id !== root.id || score % 67 !== 0 || !accountableSpeakerTags.has(root.tag)) return undefined;
  if (!['praise', 'sympathy', 'gratitude'].includes(point.intent) || point.recipient === 'manager' || point.recipient === 'supporters') return undefined;
  if (point.subject && normalizeReplyText(point.subject.name) !== normalizeReplyText(root.username)) return undefined;
  const updates: Record<string, string> = {
    CaptainsCorner: 'Appreciate you sticking with us.',
    PlayersView: 'Thanks. Really appreciate the support.',
    Dugout: 'Thank you. The support means a lot to the group.',
    CoachingRoom: 'Appreciate that. Thank you.',
    Recovery: 'I appreciate the message. Thanks for checking in.',
    Farewell: 'Thank you for following along all these years.',
  };
  return updates[root.tag];
}

function replyText(point: ReplyPoint, interpretation: ReplyInterpretation, platform: Platform, angle: Angle, parentAuthor: boolean, variation: number, supporterTeam: string, winner?: string) {
  const fan = topicWriting[point.aspect];
  const voice = platformIndex[platform];
  if (point.recipient === 'manager' && point.intent === 'praise') {
    return [
      ['The manager’s giving themselves a gold star 😂', 'I enjoy that the manager jumped into the comments just to give themselves the credit.', 'Taking your own victory lap, I see 😂'],
      ['No shortage of confidence here.', 'I’ll give you credit for the confidence. Might have to save this comment for later.', 'That’s the confidence we needed 😅'],
    ][variation % 2][voice];
  }
  if (point.praiseKind && !point.recipient) {
    const name = point.subject?.name;
    if (point.praiseKind === 'acclaim') return [
      ['Has the whole fanbase behind them today 🙌', 'Love seeing this much support in the replies. You can tell how much this lot care.', 'All the love here 👑'],
      ['You can tell what this one means to the fans.', 'Came to read the update and stayed for the amount of love in the comments.', 'Same energy from me 🙌'],
    ][variation % 2][voice];
    if (point.praiseKind === 'favourite') return [
      [name ? `${name} is an easy player to root for.` : 'Easy to see the appeal.', name ? `I get why ${name} is a favourite. Some players are just fun to follow, even on the days when they aren’t the main story.` : 'Everyone has a favourite they’ll keep checking the scorecard for.', 'Always got a soft spot for this one 🙌'],
      [name ? `You’re in good company on ${name}.` : 'Same. I always look out for this one.', name ? `Funny how quickly a name becomes the first one you look for on a team sheet. I can see it with ${name}.` : 'I think a lot of people in this thread would make the same pick.', 'One of my favourites too ❤️'],
    ][variation % 2][voice];
    return [
      [name ? `Hard to argue against ${name} after that.` : 'Hard to argue with that after today.', 'I can see why people put them right up there. Games like this are what people bring up when they make that argument.', 'Different level 👏'],
      ['One for the highlight reel.', 'I’m wary of ranking everyone off a single game, but if you’re making the case for them, there’s plenty to point to here.', 'That’s why people tune in 🙌'],
    ][variation % 2][voice];
  }
  if (point.intent === 'gratitude' && point.recipient !== 'supporters') {
    if (point.recipient === 'parentAuthor' && parentAuthor) return ['Appreciate that, cheers.', 'Thanks. Always happy to talk cricket with you.', 'Appreciate you too 🙌'][voice];
    return ['Good to see a bit of appreciation in these replies.', 'Nice to see some credit being given here. Easy for that to get lost in a match thread.', 'A bit of love in the comments ❤️'][voice];
  }
  if (point.intent === 'taunt') {
    if (!winner) return ['Starting early with the wind-ups today 😂', 'I’m assuming that’s cricket banter. Someone is going to save this for the next meeting.', 'You know someone’s keeping a screenshot 😂'][voice];
    if (supporterTeam !== winner) return ['Save it for the rematch 😂', 'Enjoy it. We’ll have this same conversation the next time the result goes the other way.', 'See you at the rematch 😅'][voice];
    return ['Someone’s keeping the receipts for the next game.', 'That comment is going to get quoted back at us when we meet again. Make the most of this one.', 'The replies at the next match are going to be lively 😅'][voice];
  }
  if (point.recipient === 'parentAuthor' && point.intent === 'disagreement') {
    return parentAuthor ? ['Which bit? I’ll hear you out.', 'Which part did you disagree with? We might be looking at different passages of play.', 'Fair enough, what did you see differently?'][voice]
      : ['What part are you pushing back on?', 'There are a couple of different points above. Which one are you disagreeing with?', 'I’m curious which bit you mean.'][voice];
  }
  if (point.confidence === 'ambiguous' && point.candidates?.length === 2 && (point.action || point.factQuestion)) {
    return `Do you mean ${point.candidates[0].name} or ${point.candidates[1].name}?`;
  }
  if (point.intent === 'unclear' || (point.confidence === 'ambiguous' && point.action)) return undefined;
  if (point.aspect === 'supporters' && ['praise', 'criticism', 'gratitude', 'suggestion'].includes(point.intent)) {
    return fan[point.intent === 'criticism' || point.intent === 'suggestion' ? 'critical' : 'positive'][voice];
  }
  if (point.decisionTiming === 'past' && point.aspect === 'selection' && point.action) {
    if (point.action === 'drop') return [
      'I can see the case for leaving them out. Whoever comes in has to justify the change.',
      'Fair to question their place. I’d still judge the decision by whether the replacement can cover the same role.',
      'I get why you’d make that selection call.',
    ][voice];
    if (point.action === 'keep') return [
      'I’d have given them a longer run too.',
      'I’m with you on giving them another game. I’d want to see how they do with a settled role before changing the XI.',
      'I’d have stuck with them a bit longer.',
    ][voice];
  }
  if (point.pricePremiumCr !== undefined) {
    const extra = `₹${point.pricePremiumCr} Cr`;
    const player = point.subject?.name;
    return [
      `If you value ${player ?? 'them'} ${extra} lower, there’s a lot you could do with the difference.`,
      `If you think ${player ?? 'the player'} was worth ${extra} less, the next question is where that money would make more of a difference in the squad.`,
      `At ${extra} less, I can see why you’d feel differently about the deal.`,
    ][voice];
  }
  if (point.intent === 'correction') {
    if (point.action === 'keep') return 'Got you. You’d keep the player and change how they’re used.';
    if (/didn.t say|never said|not what|not saying/i.test(point.text)) return parentAuthor ? 'Fair enough, I read too much into that.' : 'I read that as a point about the role as well.';
    if (point.subject) return parentAuthor ? `Ah, ${point.subject.name}. I’d taken you to mean someone else.` : `Understand what you meant about ${point.subject.name} now.`;
    return parentAuthor ? 'Fair. I misunderstood what you were getting at.' : undefined;
  }
  if (point.intent === 'question') return unanswered(point, platform);
  if (point.otherSubject && point.subject && /\b(?:over|better than|rather than)\b/i.test(point.text) && !point.action) {
    return redditComparison(point.subject.name, point.otherSubject.name, platform);
  }
  if (point.intent === 'suggestion') return selectionReply(point, platform, angle, variation) ?? fan.debate[voice];
  if (point.intent === 'agreement') return parentAuthor
    ? (platform === 'reddit' ? 'Yeah, that’s the part I was getting at.' : 'Exactly what I meant.')
    : fan[angle === 'critical' ? 'critical' : 'positive'][voice];
  if (point.intent === 'disagreement' && parentAuthor && interpretation.parentTeamId && point.aspect === 'fielding'
    && /still takes|give .* credit|blaming/i.test(point.text)) return 'I’m giving him credit. I just think the fielding is worth talking about too.';
  if (point.intent === 'sympathy') return platform === 'instagram' ? 'Hope they’re doing all right ❤️' : point.aspect === 'retirement' ? 'Hope they get a proper send-off.' : fan.positive[voice];
  if (point.intent === 'joke' && interpretation.tone !== 'sarcastic') return platform === 'reddit' ? 'This is the comment I was looking for.' : 'Had to laugh at that 😂';
  if (point.aspect === 'general' && point.intent === 'reaction') return undefined;
  if (point.aspect === 'result' && angle === 'positive') {
    if (winner && supporterTeam !== winner) return ['Fair play. Hard to argue with that result.', 'I’m on the other side of it, but I can see why you’re happy with the result. There’s plenty in that game for us to look at.', 'Fair play from the other end 👏'][voice];
    if (!winner) return fan.debate[voice];
  }
  const focused = detailedReactions.find(entry => entry.aspect === point.aspect && (!entry.angle || entry.angle === angle) && entry.pattern.test(normalizeReplyText(point.text)));
  if (focused) return focused.writing[variation % focused.writing.length][voice];
  return fan[angle][voice];
}

function redditComparison(first: string, second: string, platform: Platform) {
  return platform === 'reddit' ? `I can see preferring ${first} to ${second} if the role is the same. What would you ask them to do in the XI?` : `${first} over ${second} depends what job you want them to do.`;
}

export function planManagerResponses(input: {
  manager: PublishedSocialPost;
  parent: PublishedSocialPost;
  root: PublishedSocialPost;
  branch: readonly PublishedSocialPost[];
  interpretation: ReplyInterpretation;
  evidence: SocialConversationEvidence;
  managerTeamId: string;
  visibleReplies: readonly PublishedSocialPost[];
}) {
  const { manager, parent, root, interpretation, evidence, managerTeamId } = input;
  if (input.branch.length >= 10 || !interpretation.points.length) return [];
  const platform = manager.platform;
  const score = seed(manager.id);
  const count = score % 100;
  const affiliated = socialAuthorClub(root, root.teamIds ?? []) ?? (root.teamIds?.length === 1 ? root.teamIds[0] : undefined);
  const supporterPoint = interpretation.points.find(point => point.recipient === 'supporters');
  const team = (supporterPoint?.team?.id ?? interpretation.parentTeamId)
    ?? affiliated ?? (root.teamIds?.includes(managerTeamId) ? managerTeamId : root.teamIds?.[0]) ?? managerTeamId;
  const audience = Array.from(new Set([team, ...(!supporterPoint && !affiliated && score % 5 === 0 ? root.teamIds ?? [] : [])]));
  const parentName = socialAuthorName(parent);
  const rootFanAddressed = parent.id === root.id && !parentName.startsWith('r/') && parent.tag === 'Supporters'
    && interpretation.points.some(point => point.recipient === 'parentAuthor');
  const parentCanReply = (parent.id !== root.id || rootFanAddressed) && !isManagerSocialEntry(parent)
    && (!parent.authorKind || parent.authorKind === 'fan') && (!supporterPoint || interpretation.parentTeamId === team);
  const responders = audience.flatMap(club => socialMatchReplyAuthors(club, platform).map(username => ({ username, club, kind: 'fan' as const })))
    .filter(author => author.username !== manager.username && author.username !== parentName)
    .sort((a, b) => seed(manager.id + a.username) - seed(manager.id + b.username));
  if (parentCanReply && interpretation.tone !== 'abusive') responders.unshift({ username: parentName, club: team, kind: 'fan' });
  const used = new Set(input.visibleReplies.map(row => normalizeReplyText(row.comment)));
  const directToSelf = isManagerSocialEntry(parent);
  const handledAsAbuse = interpretation.tone === 'abusive';
  const points = interpretation.points.filter(point => handledAsAbuse ? point.intent === 'abuse' : point.intent !== 'unclear' || point.factQuestion)
    .sort((a, b) => Number(Boolean(b.factQuestion || b.position)) - Number(Boolean(a.factQuestion || a.position))
      || Number(Boolean(b.recipient || b.action)) - Number(Boolean(a.recipient || a.action)));
  const replies: PublishedSocialPost[] = [];

  for (const point of points) {
    const fact = !handledAsAbuse && point.factQuestion ? conversationFact(point, root, evidence) : undefined;
    if (!fact && count < (directToSelf ? 52 : handledAsAbuse ? 55 : point.confidence === 'ambiguous' ? 38 : 18)) continue;
    const responder = responders[replies.length];
    if (!responder && !fact) break;
    const stats = Boolean(fact && (!responder || score % 4 === 0));
    const parentAuthor = !stats && parentCanReply && responder?.username === parentName;
    const localMood = root.supporterMood?.teamId === responder?.club ? root.supporterMood : undefined;
    const contrary = (score >>> 8) % 100 < (localMood && localMood.approval + localMood.trend < 44 ? 27 : 13);
    const primaryAngle: Angle = point.intent === 'criticism' ? 'critical' : point.intent === 'suggestion' || point.intent === 'disagreement' ? 'debate' : 'positive';
    const angle = contrary ? 'debate' : primaryAngle;
    const returningSpeaker = !handledAsAbuse && !fact ? originalSpeakerReply(root, parent, point, score) : undefined;
    const text = handledAsAbuse
      ? [
        ['Bit much for a cricket thread, that.', 'Happy to talk about the game. Leave the personal stuff out of it.', 'Come on. Keep it about the cricket.'],
        ['It’s a match thread. Take it down a notch.', 'You can disagree with the comment without going after the person who wrote it.', 'That was unnecessary.'],
      ][(score >>> 16) % 2][platformIndex[platform]]
      : fact || returningSpeaker || replyText(point, interpretation, platform, angle, parentAuthor, score >>> 16, responder?.club ?? team, root.match?.winner);
    if (!text || used.has(normalizeReplyText(text))) continue;
    const day = manager.publishedAt.slice(0, 10);
    const delay = replies.length ? 1 + score % 2 : count >= 83 && !fact ? 1 : 0;
    const username = stats ? platform === 'reddit' ? 'u/TheOverCounter' : 'The Over Counter' : returningSpeaker ? socialAuthorName(root) : responder.username;
    replies.push({ id: `${manager.id}:response:${replies.length}`, rootId: root.id, parentId: manager.id,
      authorTeamId: stats ? undefined : returningSpeaker ? affiliated : responder.club, authorKind: stats ? 'stats' : returningSpeaker ? 'person' : 'fan', respondsToManager: true,
      username, comment: text, publishedAt: delay ? addDaysToDateKey(day, delay) : manager.publishedAt, platform, tag: stats ? 'ByTheNumbers' : returningSpeaker ? root.tag : 'Supporters' });
    used.add(normalizeReplyText(text));
    if (replies.length >= (platform === 'reddit' && count >= 60 && !handledAsAbuse ? 2 : 1)) break;
  }
  return replies;
}

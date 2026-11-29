import { replyWriting } from "./socialReplyWriting";

type Topic = keyof typeof replyWriting;

const batting = [
  "I’d like a replay with the fielders in shot.", "The opponent’s highlights will be a rather shorter video.",
  "I always look for the balls between the boundaries afterwards.", "The scorecard will get sent round again tomorrow.",
  "Mind you, I’d also watch what was happening at the other end.", "I want the long highlights for this one.",
  "I’d come back to that innings when talking about the batting order.", "Glad I stayed with the stream for that.",
  "The score tells you how much. The replay might tell you how.",
];
const bowling = [
  "I’d put the full spell on before bed.", "Worth keeping an eye on where the keeper was standing.",
  "I'd watch the deliveries before the wickets as well.", "I'd love to hear the batter’s version of the spell.",
  "Can we have the view from behind the bowler this time?", "The figures make me want to go back and check the field.",
  "I'd like to see what the other end was doing too.", "Glad the bowlers have got something to share in the group chat.",
  "I'd keep a copy of the bowling card after this one.",
];
const winning = [
  "That’s a scorecard I’ll look at again on the way home.", "Enjoy it before anyone starts picking next week’s side.",
  "The group chat can have this evening.", "I’ll take a night off from worrying about the table.",
  "This is why nobody in my house ever goes to bed on time.", "That'll keep me up for the highlights.",
  "Fair play to everyone who sat through the tense bits.", "I’m leaving the replay on while I make dinner.",
  "We can have the selection argument tomorrow. I’m enjoying this for now.",
];
const losing = [
  "I’ll give the highlights a miss until tomorrow.", "There’s quite a bit to think about before the next toss.",
  "I wish I could switch my brain off as easily as the stream.", "The scorecard doesn’t look any better the second time.",
  "I’ll be back for the next one, which is my own fault.", "I reckon the players will be glad there's another game to get on with.",
  "I’d want to see what we can actually fix by the next game.", "At least I can stop doing the permutations for tonight.",
  "Give the group chat a few hours to calm down.",
];
const close = [
  "I put the phone down more than once and picked it straight back up.", "Imagine trying to explain the last few minutes to someone who walked out.",
  "I’m sure I’ll feel clever about it on the replay.", "I was halfway through typing a completely different message.",
  "The scorecard is a suspiciously calm account of what just happened.", "I need to go and stand outside for a minute.",
  "I don’t think I’ll ever watch that back at normal volume.", "Glad the neighbours watch cricket too.",
  "No idea what to do with the rest of my evening now.",
];
const honours = [
  "Hope someone gets a good picture for the wall.", "You’ll see that photo on plenty of timelines tomorrow.",
  "Days like this make the long season worth following.", "There’ll be a few people back home framing that.",
  "I hope there’s a decent interview to go with the photo.", "It’s lovely seeing everyone turn up here to say something.",
  "Glad there’s a moment to enjoy it properly.", "This one will go straight in the season recap.",
  "I’ll be looking through the older clips after this.",
];
const trade = [
  "I’d compare both teams’ depth charts before picking a winner.", "I’m looking at who would fill the vacancy on the other side.",
  "The overseas slots could make a difference to how it works in practice.", "I’d want to know whether either player is taking on a different job.",
  "All the games against the old club suddenly look more interesting.", "It depends how much first-choice cricket each side can offer.",
  "I'd look at who covers the new role if the first choice is out.", "Both benches deserve a look as well as both XIs.",
  "Everyone will judge it again once we see the first team sheets.",
];
const market = [
  "I’d keep enough in the purse to cover the least flexible spot.", "I want to see what someone doing the same job goes for.",
  "You can run out of overseas places well before you run out of money.", "I’m drawing up the bench as well as the XI.",
  "The spare wicketkeeper is always the bit people forget.", "A decent price means more if you can pick the player every week.",
  "I wonder how many sides need that same role.", "I’d like to see what’s left for the bowling rotation.",
  "It’s the remaining combinations I’m interested in.",
];
const staff = [
  "I’ll watch who takes the lead on selection.", "I’d like to hear more about what the assistants are being asked to do.",
  "The scope of the job matters as much as the name.", "We should get a clearer picture by the next squad announcement.",
  "I hope they give whoever works with the younger players a clear brief.", "I’m curious how much say the coaching group has in recruitment.",
  "I’d pay attention to whether the playing roles settle down.", "It’ll be interesting to hear what the captain says about the arrangement.",
  "The next few team sheets might answer some of this.",
];
const goodbye = [
  "I’m already looking up an old scorecard.", "I hope the club makes room for a proper send-off.",
  "It’s going to feel odd seeing someone else come out in that spot.", "I can remember who I watched those games with.",
  "We’ll all remember a different innings or spell.", "There’s probably an old shirt in the cupboard I should get out.",
  "I bet the dressing room has a pile of stories we’ve never heard.", "This has sent me back to some very grainy clips.",
  "Lovely seeing people turn up here with their own memories.",
];
const availability = [
  "Hope the next update is a good one.", "I hope the player gets a say in the timing.",
  "I wish the people around them an uneventful few weeks.", "The people doing the day-to-day work deserve a bit of credit too.",
  "I’ll take the updates as they come.", "I hope home feels a bit quieter than these comments.",
  "There’ll be a lot of people pulling for them.", "I’m glad the club has put out an update.",
  "Thinking of everyone involved.",
];
const selection = [
  "I’d draw up both versions of the XI before committing.", "I want to know what job the new player would actually get.",
  "I'd check who this leaves bowling in the powerplay.", "It depends whether they’re expecting runs from that position or overs from that spot.",
  "I’d think about which role gets exposed if a starter is unavailable.", "It’d help to see the plan if the side has to bowl first.",
  "One change can move two other players down the order.", "I'd look at the opposition’s probable opening pair before picking.",
  "Give the next selection a chance to answer a specific question.",
];
const rain = [
  "Put the overs and the target on the same graphic, please.", "I’m checking the official score before doing any more maths.",
  "An update with the balls left would help.", "I've got the calculator open again.",
  "I hope the highlights explain which target was in force.", "Everyone watching on a delay is going to have questions.",
  "The number on its own tells you so little.", "Can we have the full equation in the score ticker?",
  "It’s a good reminder to check which scoreline we’re looking at.",
];
const endings: Record<Topic, readonly string[]> = {
  hundred: batting, fastHundred: batting, batting, unbeaten: batting, losingInnings: batting, bowling, five: bowling,
  win: winning, loss: losing, close, title: honours, award: honours, tradeRumour: trade, trade, retention: market, auction: market,
  staffPositive: staff, staffCritical: staff, dismissal: staff, farewell: goodbye, absence: availability, recovery: availability,
  selection, preview: selection, weather: rain, partnership: batting, record: honours, captainWin: winning, captainLoss: losing,
  fanWin: winning, fanLoss: losing, impact: selection, rainResult: rain, revisedChase: rain, superOver: close, seasonAward: honours,
};

export const composedReplyWriting = Object.fromEntries(
  (Object.keys(replyWriting) as Topic[]).map(topic => [topic, replyWriting[topic].flatMap(opening =>
    endings[topic].map(ending => {
      const punctuation = /[.!?]$/.test(opening) || /[^\w)]$/.test(opening) ? "" : ".";
      return `${opening}${punctuation} ${ending}`;
    })
  )]),
) as Record<Topic, string[]>;


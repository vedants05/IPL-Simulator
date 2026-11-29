export interface ReplyLine {
  text: string;
  children?: ReplyLine[];
}

const line = (text: string): ReplyLine => ({ text });

export const replyWriting = {
  hundred: [
    "I always start counting the singles somewhere around eighty. Suddenly every one gets a cheer.",
    "The hundred gets all the clips. I want to see how the first twenty looked too.",
    "A hundred in a T20 and I still wanted another over of it.",
    "Checked the score twice because I thought I'd misread it.",
    "Someone's having a much better evening than the bowlers.",
    "That is a very silly amount of runs. More please.",
    "Right, that's the clip I'm sending to everyone tonight.",
    "I'd have been happy with a fifty. Greedy stuff 😭",
    "Hundred up and my phone's gone absolutely feral.",
    "I need the highlights and about ten minutes to settle down.",
    "The way I'm about to make this everybody's problem in the group chat.",
    "Three figures in twenty overs. Still ridiculous when you spell it out.",
  ],
  fastHundred: [
    "A whole hundred before the rest of us have found the stream 😂",
    "I put dinner on and missed an entire century.",
    "Try explaining that number of balls to someone who only watches Tests.",
    "Anybody else keep refreshing because they thought the app was behind?",
    "The bowling card needs a minute alone after that.",
    "I'm sorry, how many balls? Read it twice and it still looks wrong.",
    "I only checked in to see how the first few overs were going. Never mind.",
    "That is an antisocial amount of hitting.",
  ],
  batting: [
    "The highlight I wanted was the ball they left alone. There was enough time to wait for something better.",
    "Give me the replay from behind the bowler. You get a much better idea of how little room there was.",
    "Some knocks make you forget there’s another batter at the other end. I kept looking up to see who had the strike.",
    "Lovely knock. That's a score I'd be happy to take every match.",
    "Just sat here smiling at the scorecard.",
    "Put the highlights up already. Some of us had to work.",
    "This is the line on the scorecard I kept coming back to.",
    "Very satisfying innings to see pop up on your phone.",
    "Take a bow. Those runs are doing a lot of the talking here.",
    "One of those innings where I forget to check what everyone else made.",
    "I was meant to be doing something else this evening. Oh well.",
  ],
  unbeaten: [
    "Never had to watch anyone else finish the job. That's a good feeling.",
    "That asterisk makes a difference when I’m looking back at who saw the innings through.",
    "And still there at the end. Lovely little asterisk that.",
    "Big score and nobody even got to send them back. Brutal.",
    "Everyone looking at the runs and I'm looking at the star next to them.",
    "The asterisk is the bit I'd be pointing at in the dressing room.",
  ],
  losingInnings: [
    "That batter gave me a reason to keep the match on when I was about ready to switch off.",
    "I can be gutted about the result and still want to watch that innings again tomorrow.",
    "A losing scorecard is a rough place to leave an innings people ought to remember.",
    "Getting that many and still walking off beaten. Horrible feeling.",
    "I keep looking at that score and then at the result. Ouch.",
    "Sometimes the best innings of the game gets you a very long ride home.",
    "Can't believe there's a losing scorecard with that innings on it.",
    "Brilliant knock. I'm still too annoyed about the result to enjoy the clips.",
    "Save me the 'only the result matters' stuff for tomorrow. That was worth watching.",
    "Deserved a happier photo at the end of it.",
    "The individual score and the team score told two completely different stories tonight.",
  ],
  bowling: [
    "The highlight cut makes bowling look like something you only do every sixth delivery. Let me see the whole spell.",
    "My favourite part of a spell is watching the batter run out of obvious places to hit.",
    "Give me a replay with the field in shot. I want to see what the bowler was asking the batter to do.",
    "Bowlers are allowed to ruin evenings too. Glad somebody remembered.",
    "That's the side of the scorecard I came here for.",
    "Get the wickets up. I've got a few people to send them to.",
    "Love opening the app and finding a bowling performance at the top for once.",
    "Those figures will do very nicely, thank you.",
    "The batting clips can wait. I want the spell first.",
    "That's a proper shift with the ball.",
    "Somebody give the bowler the big photo for once.",
  ],
  five: [
    "Five wickets takes a while to sink in when you see the whole card together.",
    "I’d be handing that ball back with both hands.",
    "Five in a T20. Give them the ball and the whole scorecard.",
    "Half the wickets in one pair of hands. Ridiculous.",
    "Imagine being the next batter walking out and seeing that figure on the board.",
    "The fifth is where I'd start checking whether somebody had set the game to easy.",
    "A five-for in twenty overs never looks normal. What a night.",
    "Keep that match ball somewhere safe.",
  ],
  win: [
    "Nice to open the table without having to do maths for once.",
    "The replay is going on as soon as I get home. Might just leave it on in the background all evening.",
    "Two points and I can enjoy the rest of my evening.",
    "That'll do me. Good night everyone 💜",
    "Suddenly very interested in reading the table again.",
    "Amazing how much better dinner tastes after a win.",
    "Opening the group chat with a completely different attitude now.",
    "I will be pleasantly unbearable about this until the next game.",
    "Happily taking the points and going to bed.",
    "Finally get to watch the highlights without skipping the last bit.",
  ],
  loss: [
    "I think tomorrow is a better day to decide what I actually want changed.",
    "It’s the quiet walk after a loss I hate. Everyone seems to have run out of things to say.",
    "I’m interested in who responds next game. The selection arguments can wait until morning.",
    "Well that's the highlights off my list tonight.",
    "Love this team. Currently refusing to open the group chat.",
    "I'll be back next game. Let me be miserable about this one first.",
    "The score on the lock screen is a bit personal at this point.",
    "Anyone asking about cricket tomorrow is getting a very short answer.",
    "They've done it again. Made me emotionally invested in a terrible evening.",
    "Fair play to the winners. I’m still turning my phone over.",
    "Give me a night before I start picking a completely new eleven.",
  ],
  close: [
    "I was already preparing the message for the group chat. Had to rewrite it twice.",
    "Anyone who watched with me knows I had a completely different opinion two balls earlier.",
    "The relief lasted about as long as it took me to start thinking about the next fixture.",
    "Can we have one normal finish please. Just the one.",
    "No idea what I was meant to do with my hands for that ending.",
    "Watching the score refresh was not good for me.",
    "I need about three minutes of silence after that.",
    "Both sides owe their fans a quiet evening after that.",
    "I walked out of the room and made it exactly two steps before coming back.",
  ],
  title: [
    "I want to see the team bus when it gets back.",
    "There’s someone in every family chat who can finally stop talking about the last final.",
    "I’d give a lot to hear what that dressing room sounds like right now.",
    "Champions. Keep reading it and it keeps feeling new.",
    "That's going to be the first photo in the family chat tomorrow.",
    "I don't know how I'm meant to sleep after this.",
    "Enjoy this one. You spend a whole season hoping for exactly this evening.",
    "Get the trophy photo printed while it still feels unreal.",
    "Fair play. I didn't want them to win it and they absolutely earned it.",
    "This is the photo I'll bring up every time somebody asks why I watch.",
  ],
  award: [
    "Someone has to pick one name. Glad we get to talk about everybody else in the comments too.",
    "That's a nice little thing to have with you on the journey home.",
    "Always enjoy seeing how differently people remember the same performance.",
    "That smile is doing all the talking. Enjoy it!",
    "Love seeing your name on that card.",
    "Take the award home and let someone else do the dishes tonight.",
    "The first highlights I'm looking for tomorrow.",
    "Fully deserved 👏",
    "Little thing for the mantelpiece. Big night for the rest of us.",
  ],
  tradeRumour: [
    "I can believe a club has asked. I'd be more surprised if the two sides had agreed a return.",
    "The names linked are interesting. I wonder if the clubs even agree on which of them is the main piece.",
    "The squads looking like a fit only gets you so far. The player still has to fancy the move.",
    "Seen this go from a passing mention to a full depth chart in about twenty minutes.",
    "I'll believe it when I see a shirt photo.",
    "I like the idea. I am less brave about opening the replies from their fans.",
    "Interested can mean somebody asked a question. This window makes me tired.",
    "Fine, I'll allow myself exactly ten minutes of getting carried away.",
    "I hope someone at the club has thought about who would actually lose their spot.",
    "Tell me what we'd have to give up and I'll tell you how excited I am.",
    "The group chat already has three versions of a deal nobody's signed.",
    "Everybody's picked a winner in a trade that hasn't happened yet.",
  ],
  trade: [
    "I’ve been looking at both squads since the news. Who inherits the vacant role may tell us more than the announcement did.",
    "Now that it's done, I’m curious which team has another move to make.",
    "I'd judge the exchange after we see who actually starts. A player can mean very different things to those two clubs.",
    "Changing teams is one thing. Changing the overs or batting position you get is where it gets interesting.",
    "It's really happening then. Going to take a minute to get used to those colours.",
    "I can see the thinking. Still a bit gutted about who we're saying goodbye to.",
    "This will look different once we see who actually plays every week.",
    "Wish them well. I also want us to have got this massively right.",
    "Put the new team sheet in front of me and then I'll have an opinion.",
    "Love a trade that makes both sets of replies nervous.",
    "The fee chat can wait. I'm just hoping they get a proper go.",
  ],
  retention: [
    "I’d put the retention price next to what it costs to buy back the same role.",
    "You can like the player and still struggle to fit the price into a sensible purse.",
    "There’s value in someone whose role is already settled. I’d want to be pretty sure the replacement can do the same job.",
    "I’ll reserve judgement until we see which names are available for the vacancies they’ve left.",
    "Finally, a list I can read without opening twelve rumour accounts.",
    "Glad a few familiar faces are staying. Still going to miss the ones who aren't.",
    "Feels like the auction starts now in everybody's head.",
    "I know there’s a budget. I can still be sad about the names missing.",
    "Give these decisions a month. The list makes more sense once you see the whole squad.",
    "This is the part where I remember how attached I get to a squad.",
  ],
  auction: [
    "I want to see who was still bidding near the end. That tells you a fair bit about how scarce the role was.",
    "One price makes more sense once you put the remaining purse and open slots next to it.",
    "I always get attached to a bargain before checking whether there's a place for them in the XI.",
    "The first team sheet will tell us whether that was money for a starter or expensive insurance.",
    "Welcome aboard. Hope you get a run of games to find your feet.",
    "The auction hasn't finished and I've already moved them around my XI four times.",
    "Good pickup if they’ve got an actual job for them.",
    "Hope somebody tells them the role before the fan accounts start assigning one.",
    "There's my cue to open the squad list again.",
    "I like the player. The proper judgement starts when we see the rest of the squad.",
  ],
  staffPositive: [
    "I want to see who ends up working with the young players when the season gets busy.",
    "I'm curious what the first squad discussion looks like under this group.",
    "I'd like to see what they can do with a whole squad and a bit of time.",
    "Good luck. The team sheet is where we'll find out what the plan is.",
    "I can get behind this. Give them a fair run.",
    "I'm cautiously in. Ask me again after a month of team sheets.",
    "Good first feeling. Still keeping a little room to be convinced.",
  ],
  staffCritical: [
    "I’d like to know which selection decisions actually sit with the coach.",
    "If anyone talks about a new direction, I hope they can name what it means for the XI.",
    "I hope the club knows exactly what this changes.",
    "I'm going to need something more convincing than another statement.",
    "The next few team sheets will tell me whether anyone's listened.",
    "I'll give them a chance. The people making the appointment have less credit with me.",
    "People can be frustrated and still hope it works. I'm there.",
  ],
  dismissal: [
    "The next appointment will tell us a lot about what the board thinks went wrong.",
    "I’d watch what happens to the assistants. A change at the top can leave plenty of the old arrangement in place.",
    "Wanted a change and still feel a bit grim seeing it confirmed.",
    "I hope the people making this decision are asking what they got wrong too.",
    "Thanks for the work. It’s a rough way to say goodbye.",
    "I'd have given them longer. Hope there's a better plan behind the announcement.",
    "First thing I want to know is who stays on to do the work with the players.",
    "Hard job. Easy for the rest of us to be wise after the announcement.",
  ],
  farewell: [
    "There’ll be a moment next season when my brain still expects you to walk in.",
    "Some of my favourite memories are from games most people have long forgotten.",
    "The first shirt I bought had your name on it. Still got it.",
    "Didn’t think I was going to be this sad reading a caption.",
    "Thank you. Hope you get to watch a game next year with your feet up.",
    "It's going to look strange without you there.",
    "From the other end of the rivalry, genuinely glad I got to watch you.",
    "Funny how a retirement post makes you remember where you watched all those games.",
    "I was ready for the rumours. I wasn't ready for the goodbye.",
    "Much love. The game gives you a lot and asks for even more.",
  ],
  absence: [
    "I'd like whoever covers the role to know they'll get a fair run at it.",
    "There's room to miss a player and still be excited to see what the stand-in can do.",
    "Hope they get the time they need. The club can sort the cricket out.",
    "Gutted we won’t see them. Fair enough all the same.",
    "Glad we know early. Gives whoever comes in a chance to prepare.",
    "That spot on the team sheet just got a lot more interesting.",
    "Selfishly I'd love them out there. Hope it all goes well regardless.",
    "Please give the replacement a proper run. Tough enough stepping in once.",
    "Wishing them well. It does make the next selection a bit awkward.",
  ],
  recovery: [
    "Good news to read on an ordinary day.",
    "There’s a lot of work between the updates we see. Really pleased for everyone involved.",
    "Very, very good to see you back around the team.",
    "Missed seeing that name in an update. All the best.",
    "Big first step. Hope the next one feels good too.",
    "Welcome back. No rush from this end.",
    "Lovely update to see pop up today ❤️",
  ],
  selection: [
    "I'd give the change two games if there’s a clear role attached to it.",
    "The useful comparison is the two players doing the same job. Otherwise we're arguing over different versions of the XI.",
    "I keep changing my mind depending on who I think takes the new ball for the other side.",
    "I’m fine with moving someone if we can say what we’re expecting to improve.",
    "I'm happy to see us try it. Just give the combination more than one game.",
    "I’d like to see the roles before calling it a good eleven.",
    "That team sheet has given the group chat its evening back.",
    "There’s always one name on the sheet I need to talk myself around to.",
    "Fine with the pick. Curious what it means for the batting order.",
    "Tell me where they're batting before we all start arguing.",
    "I can see why they'd want the extra option. Hope the rest of the side can cover it.",
  ],
  preview: [
    "I’ll be looking out for who gets the first over. It usually tells you what the captain expects from the surface.",
    "I’ve changed my mind on the opening pair twice already.",
    "The toss is probably going to undo half the team sheet I’ve been working on.",
    "Already planning my evening around this and I'll pretend it was an accident.",
    "Group chat reckons we're calm. Group chat is lying.",
    "Just want a good game and ideally about two points.",
    "Waited all week for this. Ask me if I'm enjoying myself at the toss.",
    "Fine, I'll make sure the telly is free.",
    "The bit before a match where everyone’s ideal XI is still winning.",
  ],
  weather: [
    "I’ve learned to wait until the covers move before getting hopeful.",
    "Good evening to everyone watching a replay of a game the broadcaster has already shown twice.",
    "Nothing more dangerous than a cricket fan with a weather app.",
    "Give the ground staff a round of applause before we all start picking targets.",
    "I'm on my third forecast and it’s definitely made me less informed.",
    "I hate guessing what a chase might look like from under a cover.",
    "Today I've learned a great deal about clouds against my will.",
  ],
  partnership: [
    "I’d be curious how often a single got the more awkward batter back on strike.",
    "The stand is the bit I'd show someone who only ever looks at the two individual scores.",
    "Two names get a score of their own on the card. This is the number I'd circle.",
    "I always check the partnership first. Some games look entirely different that way.",
    "Would happily watch the whole stand again, singles and all.",
    "It's the pair I remember from that innings.",
    "Put both names in the headline. That's the bit I came for.",
  ],
  record: [
    "Nice to have a reason to look up the old scorecards as well.",
    "I always wonder which ordinary game in the middle of that run made the record possible.",
    "A nice little change to make someone edit the record book.",
    "That’s the number people will keep posting for the next few seasons.",
    "Someone is definitely bookmarking this for a quiz.",
    "Love knowing I'll see this again every time someone gets close.",
    "The scorecard's getting saved for that one.",
  ],
  captainWin: [
    "Hope the whole side gets a quiet minute to enjoy the win.",
    "I'd like to hear how the captain saw the game once the dressing room has settled.",
    "Thanks for backing the side all the way through skipper.",
    "You enjoy those points. We certainly will.",
    "Can confirm the people behind you are still making noise.",
    "Good effort from the whole side. Lovely seeing you lot enjoy it together.",
    "Nice to hear from the captain before I've even stopped celebrating.",
  ],
  captainLoss: [
    "I’ll be watching which parts of the plan they keep in the next game.",
    "It must be hard finding anything useful to say while you’re still that close to the result.",
    "Appreciate you coming on here after a rough night.",
    "Still behind you. I'd be lying if I said that one didn't sting though.",
    "Thanks for saying something. I hope the dressing room keeps talking honestly about it.",
    "We'll be there next game. Get your head clear and go again.",
    "Fair words. I'd like to see what changes on the field next time.",
  ],
  fanWin: [
    "Nobody in our row ever knows what to do with their hands after a result like that.",
    "My seat is suddenly the best seat in the ground.",
    "I'll allow you to be unreasonable for one evening.",
    "Same mood here. Nothing useful coming out of me till tomorrow.",
    "I won’t be doing any sensible reviewing either. Pass the highlights.",
    "Finally somebody in this chat with the correct level of composure. None.",
    "Just enjoying having cricket to talk about at work tomorrow.",
  ],
  fanLoss: [
    "There’s usually a point on the way home when somebody starts looking at how we can win the next one.",
    "I'll get back to picking the XI once I’ve stopped staring at the result.",
    "I’m with you. Save me a seat for the next terrible decision.",
    "I've got the same problem. Give me till tomorrow and I’ll remember why I love it.",
    "You and me both. I'm leaving the team selection chat unread tonight.",
    "As someone whose team won, I promise we're about one game away from sounding the same.",
    "I’ll defend everybody's right to be miserable for a bit after that.",
  ],
  impact: [
    "I’d like to see the batting-first and bowling-first versions side by side before judging the switch.",
    "The interesting bit is who gets squeezed out when you use the option early.",
    "I keep a spare bowler in my imaginary XI. The difficult part is deciding when I’d actually use them.",
    "I can see why they made the switch. I'm interested in what they gave up to make it.",
    "I'd keep the same option in reserve and decide a bit later next time.",
    "I’d probably make that same call with the same innings in front of me.",
    "I wonder if they saw that as a plan from the toss or a change the match forced on them.",
    "If you’re changing the Impact option, you’ve got to tell me whose job you’re giving up too.",
  ],
  rainResult: [
    "I’d put the adjusted equation in the write-up before comparing the two totals.",
    "Took me a while to get my head around what the second innings was actually chasing.",
    "My evening was rain radar, calculator, scorecard, in that order.",
    "Every time I thought I knew the target somebody posted a new number.",
    "Rain games make me miss the luxury of simply needing eight an over.",
    "Thank you to the person in the group chat who worked out the target for the rest of us.",
    "I'll take a result. I had already mentally made peace with the covers.",
  ],
  revisedChase: [
    "My group chat has three different versions of the target. Sharing the official one again.",
    "The new rate needed is what I wanted on screen as soon as they came back out.",
    "The new target is only half the equation. I always need the overs right next to it.",
    "Wish every score graphic after a rain break put the revised chase first.",
    "Thank you. I was wondering why the required rate on the scorecard made no sense.",
    "Putting the target and the overs next to each other saved me a trip to three different apps.",
    "That explains why the two totals looked odd together.",
    "This is the one number my group chat needed.",
    "I’d been comparing the two scores straight up. There’s my mistake.",
  ],
  superOver: [
    "I’d sooner pick the batter by the bowler they’re facing than go straight to the top scorer.",
    "I wonder whether the two batters have talked through which end each of them wants.",
    "I'd have a different pair ready if the other side went with spin.",
    "I always find it harder to pick the bowler. They have to be ready for whoever walks out.",
    "First name down for me is the batter who can get going from ball one.",
    "I'd take a boundary hitter and someone who'll still run hard if the first two balls go nowhere.",
    "With six balls I'd pick for the bowler we're facing. I wouldn't automatically send out the regular openers.",
    "I'd want one left-hander in the three if the club has a decent matchup. Makes it harder to set the same field all over again.",
    "I'd have the safer pair start and keep the biggest hitter third. I know that sounds backwards for six balls.",
  ],
  seasonAward: [
    "Checking how close the race was halfway through makes the final tally more impressive.",
    "The shortlist is a good excuse to watch a few performances I missed earlier in the season.",
    "One good month gets you in the conversation. It takes a lot to stay in it all season.",
    "I’ll remember this race for how many times I thought somebody else had got away.",
    "A whole season’s work in one photo. Well played.",
    "One of those awards that takes a lot of good evenings to earn.",
    "Fully deserved. This is the clip I’m sending to the family chat.",
    "I like that we get a moment for the season somebody put together, even after the final’s done.",
    "And now I want a reel of all the little things that got them there.",
  ],
} satisfies Record<string, string[]>;

export const redditExchanges = {
  batting: [
    {
      text: "I’d start the replay well before the first big shot.",
      children: [
        {
          text: "Exactly. I want to see what length they were happy to leave alone.",
          children: [
            {
              text: "That would help explain which length the bowler stopped trusting."
            }
          ]
        },
        {
          text: "I'd go one better and watch from behind the stumps if they've got that angle."
        }
      ]
    },
    { text: "Wish the highlights included a few singles. A big innings usually feels different when you can see how they kept the strike moving.", children: [
      { text: "Yeah, otherwise it looks like a different bowler volunteered for a six every ten seconds.", children: [
        line("I'd watch that as a separate competition to be fair."),
        line("The editor would finally get to cut out the field changes."),
      ] },
      line("Give me a whole over. You can see what the batter is doing with the first ball and the last."),
      line("I'd settle for the score staying on the screen through the replay."),
      line("The shot I want in the highlights is the one that gets the hitter back on strike."),
    ] },
    { text: "I liked the batting. I'm also trying to resist naming an entire season off one scorecard.", children: [
      line("That's sensible. I'm taking the evening off from being sensible though."),
      line("You can enjoy a knock and still want a proper sample. Both are fair."),
    ] },
  ],
  losingInnings: [
    {
      text: "I'd be careful saying the batter should have done more just because the team lost.",
      children: [
        {
          text: "Agreed. The extra runs somebody wanted still had to come from deliveries somebody could actually face.",
          children: [
            {
              text: "Right. Look at who had the strike when the rate started climbing."
            }
          ]
        },
        {
          text: "The harder question is what the side can change so the next innings like that is enough."
        }
      ]
    },
    { text: "I can think it was the best innings on the day and still think their team got deservedly beaten.", children: [
      { text: "Exactly. 'Deserved better' is about the player. Nobody's asking to change the points.", children: [
        line("I'd defend that distinction. It gets lost once everybody starts arguing about the award."),
        line("Wait until the awards thread. Same argument with more capital letters."),
      ] },
      line("And sometimes the other side just has three decent knocks instead of one brilliant one."),
      line("I nearly agree. I’d only add that the match situation matters if we're comparing the innings."),
      line("I think that's why the award and the points are separate things."),
    ] },
  ],
  result: [
    {
      text: "I’m interested in what each team will try again when they meet on a different pitch.",
      children: [
        {
          text: "I’d start with the powerplay. A plan that depends on movement may need a different bowler on a flat deck.",
          children: [
            {
              text: "And if you move a bowler to the front, who's covering their usual overs later?"
            }
          ]
        },
        {
          text: "I'd actually look at the batting order first. The next pitch could make a different opening pair worth trying."
        }
      ]
    },
    { text: "My group chat will have picked our next XI before anyone opens the full scorecard.", children: [
      { text: "Our group chat has one locked-in selection. The last person to make runs.", children: [
        line("For the captaincy too, naturally."),
        line("Keep them out of the bowling figures. They'll appoint two captains."),
      ] },
      line("I ask everyone for their XI at the toss and again at the end. It's a fun archive."),
      line("The sensible one in ours has muted it until tomorrow."),
      line("I'd still hear them out. I just want them to name who they'd leave out as well."),
    ] },
    { text: "I'm interested in what both teams actually keep from tonight when they play again.", children: [
      line("Same. Neither side needs to change every spot because of one result."),
      line("I tend to look at which jobs were difficult to cover, even when the side won."),
    ] },
  ],
  market: [
    {
      text: "Before I decide whether I like this, I want to draw both sides’ team sheets.",
      children: [
        {
          text: "Do the batting-first and bowling-first ones. The extra bowler can hide a spot that suddenly needs filling.",
          children: [
            {
              text: "Good point. I'd also mark the overseas slots before pencilling in a replacement."
            }
          ]
        },
        {
          text: "I’d add the bench too. A move can look fine in the first XI and take away the only cover you've got."
        }
      ]
    },
    { text: "I keep coming back to who actually gets games if this is how the squad ends up.", children: [
      { text: "That's my concern too. A useful player can still be an odd fit if the role is taken.", children: [
        line("And if they're the cover, I'd want the club to be clear about that early."),
        line("Good point. I was looking at the names without trying to fit them into an eleven."),
      ] },
      line("Depends on who else moves. I'm saving my strongest take until then."),
      line("I think the competition is healthy. I'd rather have a proper selection debate."),
      line("Exactly. Buying cover is fine if that's the plan, but I keep seeing people write them straight into the XI."),
    ] },
  ],
  selection: [
    {
      text: "I’m more interested in the job than the name on the team sheet.",
      children: [
        {
          text: "Same. If you ask the new No. 3 to do a different job, a straight strike-rate comparison will be misleading.",
          children: [
            {
              text: "I'd split it by whether they're coming in during the powerplay or after it."
            }
          ]
        },
        {
          text: "Sometimes the job is exactly where I'd make the change. The old player might be fine doing something else."
        }
      ]
    },
    { text: "I'd like to see this combination get a second match if the first one goes wrong.", children: [
      { text: "If it's the balance that goes wrong, fine, change it. If someone edges one in the first over, I'd try again.", children: [
        line("That's exactly where I'd draw the line."),
        line("The second team sheet might tell us more than the first match does."),
      ] },
      line("Would also help if we knew what they wanted each batter to do."),
      line("Only exception for me is if conditions are completely different next time."),
    ] },
  ],
  farewell: [
    {
      text: "I wonder which match everyone here will go back to first.",
      children: [
        {
          text: "Mine will be whatever I watched with my dad. I can remember the room more clearly than the score.",
          children: [
            {
              text: "I get that. I remember who I rang afterwards before I remember who won."
            }
          ]
        },
        {
          text: "I’m looking for the old programmes. The highlights are going to be all the obvious ones."
        }
      ]
    },
    { text: "Retirement announcements always send me looking for my oldest ticket.", children: [
      { text: "Mine's still in a drawer. Some of the ink has disappeared and I'm keeping it anyway.", children: [
        line("I've got a programme in that exact condition. You're in good company."),
        line("Take a photo of it while you can still make out the date."),
      ] },
      line("Someone asked me what I'd frame from the IPL. It would be a ticket before a shirt."),
      line("Now I'm remembering how many matches I watched sitting on the floor by the telly."),
    ] },
  ],
  staff: [
    {
      text: "My first question is who takes the lead on selection with this staff arrangement.",
      children: [
        {
          text: "And whether that person also has a say at the auction. It's hard to build an XI around jobs nobody recruited for.",
          children: [
            {
              text: "That’s what I’d ask the club when they explain the next appointment."
            }
          ]
        },
        {
          text: "I’m more interested in what the assistants get to own. I hope each one has a clear remit."
        }
      ]
    },
    { text: "The next selection is going to tell us more about the coaching setup than the statement did.", children: [
      { text: "I'd look at the roles in that XI too. A familiar side can be asked to play quite differently.", children: [
        line("Fair. I was thinking about names when I should be watching who goes in at three."),
        line("Especially who gets an over when the obvious option is having a bad night."),
      ] },
      line("Give them a couple of games. There could be a lot riding on who’s available first up."),
      line("The other thing I want to know is who the captain leans on during the match."),
    ] },
  ],
  absence: [
    {
      text: "I'd tell the stand-in what their job is for the next few games and stick with it.",
      children: [
        {
          text: "Especially if they're doing a different job from the missing player. Looking for a like-for-like replacement every week gets tiring.",
          children: [
            {
              text: "You could even split the missing role between two people if the XI has room."
            }
          ]
        },
        {
          text: "I hope that gives the player time to come back at their own pace too."
        }
      ]
    },
    { text: "Hope the replacement gets a clear job. It's hard coming in when everyone just asks you to be the player who's missing.", children: [
      { text: "I'd be happy changing two roles a little if it means nobody has to copy somebody else's game.", children: [
        line("Exactly. Use what the replacement does well and cover the rest with the side."),
        line("I'd especially back that if you know in advance how many games the change is for."),
      ] },
      line("Agreed. It would also help if the fans give them more than one appearance."),
      line("I think it depends what the side loses. Some roles really do need a like-for-like pick."),
    ] },
  ],
} satisfies Record<string, ReplyLine[]>;

export const additionalRedditExchanges: Record<keyof typeof redditExchanges, ReplyLine[]> = {
  batting: [{ text: "Some innings I want to see once. This one I want to watch with the score hidden.", children: [
    { text: "I do that with replays. Amazing what you notice when you stop doing the run-rate maths.", children: [
      line("Especially how often the batter makes the field move."),
      line("I need the score to tell me when I’m allowed to relax."),
    ] },
    line("I’d do the opposite. Put the whole scorecard on the screen and let me pause."),
    line("I'd still peek. I'm terrible at watching a replay like it's live."),
  ] }],
  losingInnings: [{ text: "The worst bit of an innings like that is knowing the highlights will start with the result.", children: [
    line("Somebody needs to cut a version that just follows that batter."),
    { text: "They'll still put the winning moment in the thumbnail.", children: [
      line("Complete with the score so nobody gets to pretend it ended differently."),
      line("And yet here I am opening it again after work."),
    ] },
    line("I'd still want the context. The result is part of what made it such a rough watch."),
  ] }],
  result: [{ text: "My household has already reversed every opinion we had at the toss.", children: [
    { text: "We have a family rule that you can only make one prediction. It survives about an over.", children: [
      line("I make mine vaguely enough to claim it later."),
      line("I'd watch an entire match with everyone's toss prediction pinned at the top."),
    ] },
    line("I tell my brother to keep the receipts and then complain when he actually does."),
    line("At least you made yours before the game. I've got friends giving it the big one in hindsight."),
  ] }],
  market: [{ text: "I wish the window came with a little diagram of where everybody was supposed to bat or bowl.", children: [
    { text: "That would end half the rumours. The imagined XI is doing a lot of work right now.", children: [
      line("It would also make it obvious how often we forget to pick a keeper."),
      line("Or how many bowling overs we're quietly asking one person to cover."),
    ] },
    line("I'd settle for hearing what job the club has in mind before watching people argue about the price."),
    line("Half the fun is drawing the diagram badly yourself."),
  ] }],
  selection: [{ text: "I have reached the stage of a selection debate where I've accidentally built an XI with two captains.", children: [
    line("Mine had five openers. Nobody wanted to bat at four."),
    { text: "Do either of your captains bowl at the death? That's still my first question.", children: [
      line("One can. The other will have to look concerned from mid-off."),
      line("Good point. I had spent a suspicious amount of time on the top order."),
    ] },
  ] }],
  farewell: [{ text: "The weirdest bit will be the first team sheet next year. It'll take me a second to remember why the name's missing.", children: [
    { text: "It's always the little things you notice later. I still look for a favourite player in the fielding positions.", children: [
      line("Especially when somebody else is suddenly at the spot you'd always looked towards."),
    ] },
    line("I'll probably notice it when the teams come out. Those old routines stick with you."),
    line("Same. The goodbye post has only just made it feel real."),
  ] }],
  staff: [{ text: "I'll be watching how the players talk about their roles over the next few games. That's where this will become tangible.", children: [
    line("I'd listen to the players who've been in and out of the side in particular."),
    { text: "Post-match interviews are more interesting when somebody can explain exactly what they were sent out to do.", children: [
      line("Especially if they can explain it after a loss. That's when the stock answers usually come out."),
    ] },
    line("I'd still give the setup a little time before reading too much into one interview."),
  ] }],
  absence: [{ text: "I hope we get used to the replacement having their own way of playing the role.", children: [
    { text: "Could be a chance to learn something about the squad before everyone is available again.", children: [
      line("In which case I'd give them an actual stretch of games to make it count."),
    ] },
    line("Some fans will take a game to come round. That's normal if they're used to a favourite in that spot."),
    line("The first team sheet will give us a better idea of what the club is trying."),
  ] }],
};

export const platformReplyWriting = {
  x: {
    hundred: ["CENTURY. I'm up.", "Well that's the scorecard getting pinned.", "Oh this is going on the timeline ALL evening."],
    fastHundred: ["I've had slower lunch breaks.", "Are the bowlers allowed to leave the group chat?", "Someone check the refresh button is all right."],
    batting: ["My timeline needed that.", "Scores like this are why I never mute match updates.", "Yeah I’m going to be annoying about that knock."],
    bowling: ["Bowling timeline we are so back.", "This is why I have wicket notifications on.", "Put that spell above the batting highlights please."],
    win: ["Timeline suddenly looking a lot friendlier.", "Keeping the score on my screen a bit longer.", "Two points and I'm approving everything in the group chat."],
    loss: ["Muting cricket for exactly one evening.", "I see the score has followed me onto the timeline. Class.", "Deleting none of my predictions. I deserve to see them."],
    close: ["That was not good for the resting heart rate.", "Put the phone down. Picked it right back up.", "Very calm and sensible behaviour from me for that finish."],
    tradeRumour: ["The replies are doing a full contract negotiation from one line.", "Wake me when there’s a shirt number.", "One rumour and the fan accounts are already doing swap graphics."],
    trade: ["The first match in the other shirt is going to feel so odd.", "Fair play to whoever had that exchange on their list.", "Going to need a minute with the new squad list."],
    farewell: ["Been there since before I knew how to keep score. That one's got me.", "Didn’t expect to read that today. Thanks for the years.", "Timeline full of people finding their old photos. Lovely stuff."],
    absence: ["Cricket can wait. Get right first.", "That's a big hole in the XI. Wishing them well.", "Hope the next update is good news."],
    selection: ["That is one way to wake up the timeline.", "Leaving my team sheet in the drafts where it belongs.", "I can see the idea. Now let it have a chance."],
  },
  instagram: {
    hundred: ["Straight into the family chat.", "Frame the scorecard ❤️", "Save that bat somewhere good.", "I'm going to be showing this post to everyone tomorrow."],
    fastHundred: ["My brother sent me the score and I thought it was a screenshot from a game 😭", "We were still getting settled in and you were already at a hundred."],
    award: ["That belongs on the shelf in the front room.", "Don't let anyone talk you out of posting this twice.", "That's one for the people who've been there since the start ❤️"],
    win: ["Keeping this one in the matchday folder.", "Everyone on the sofa went up at once.", "Love a full-time photo where you can tell how much it means."],
    loss: ["Back here for the next one.", "Still wearing the shirt tomorrow. Maybe under a jumper.", "Hope the journey home isn't too quiet."],
    title: ["Got mum to take a photo of the telly. Going to keep it anyway.", "We used to talk about nights like this. Look at it now ❤️", "This is the one that goes up on the wall."],
    farewell: ["My brother had your poster on his wall. It’s still there.", "All the best for whatever you do next. Going to miss seeing you out there.", "There's a whole childhood in that photo."],
    recovery: ["Glad to see you smiling again.", "Everyone in this house is rooting for you.", "Take it a step at a time. We'll be here."],
    absence: ["Rest up. Plenty of people here pulling for you.", "Hope you're surrounded by good people through it ❤️", "We'll keep a seat warm for when you're back."],
    auction: ["That shirt suits you already.", "Looking forward to seeing you out there ❤️", "Welcome! Hope your first home game is a loud one."],
  },
} satisfies Record<"x" | "instagram", Partial<Record<keyof typeof replyWriting, string[]>>>;

export type InjuryActivity = "batting" | "bowling" | "keeping" | "fielding";

type ReasonSet = { match: readonly string[]; background: readonly string[] };

function reasons(match: string, background: string): ReasonSet {
  return { match: match.split("|"), background: background.split("|") };
}

const catalogue = {
  impact: reasons(
    "A deflection struck the player during play|Took a blow in a collision with another player|Landed heavily after diving|Tumbled into the boundary padding|Was struck by a ball that bounced sharply|Caught a limb beneath their body in a fall|Slid into the advertising boards|Clipped the practice net frame while retrieving a ball before play|Took a knock stepping over the boundary equipment|Was struck by a stray throw during the warm-up",
    "Fell against a kit trunk|Dropped a piece of gym equipment onto a limb|Bumped into a teammate during a shuttle drill|Slipped on a wet changing-room floor|Took a stray ball in the indoor nets|Caught a limb against a bench while moving equipment|Fell from a low step during a circuit|Landed on a hard surface during a training drill|Knocked into a door frame while carrying gear|Tripped over a ball basket during practice",
  ),
  legMuscle: reasons(
    "Felt a pull accelerating from a standstill|Pulled up while decelerating after a sprint|Felt discomfort pushing off on wet turf|Reported tightness while changing direction|Felt pain lunging sideways|Pulled up recovering from a slide|Felt a twinge extending a stride to reach the ball|Reported discomfort while climbing the pavilion steps|Felt a pull landing after a jump|Reported stiffness after repeatedly stopping and starting",
    "Pulled up during hill sprints|Felt a pull during resisted running|Reported pain after a heavy strength session|Felt discomfort during a shuttle drill|Pulled up while skipping rope|Felt a sharp pull stepping off a low box|Felt discomfort climbing stairs the morning after training|Reported tightness on a recovery jog|Felt a twinge during a warm-up stretch|Felt pain stepping out of a vehicle after travel",
  ),
  torso: reasons(
    "Reported discomfort turning sharply to follow the ball|Felt a pull stretching sideways during play|Reported pain after landing heavily|Felt stiffness rising from a low crouch|Felt pain twisting to avoid a collision|Reported discomfort bracing during a stumble|Felt a twinge bending to pick up equipment before play|Reported stiffness after a prolonged fielding stint|Felt a pull recovering from a dive|Reported pain after taking a blow to the body",
    "Felt pain during rotational strength work|Reported stiffness after a long coach journey|Felt discomfort lifting a kit bag|Felt a pull during a mobility session|Reported pain after slipping on a wet floor|Felt discomfort during a medicine-ball exercise|Reported symptoms when getting out of bed|Felt stiffness after carrying training equipment|Reported pain after a heavy loading session|Felt a pull while reaching to set up practice equipment",
  ),
  stress: reasons(
    "Reported recurring pain late in the match|Symptoms returned after consecutive fixtures|Discomfort increased during the warm-up|Persistent soreness prompted an assessment after play|Reported worsening symptoms after repeated changes of direction|Pain returned while moving at match intensity|Felt recurring discomfort after a long time on the field|Reported pain after attempting to resume play|Symptoms grew more noticeable as the match progressed|Reported pain on returning to the dressing room",
    "Recurring pain was assessed after a heavy training block|Symptoms returned when training intensity increased|Discomfort persisted on rest days|Pain appeared during a conditioning run|Reported discomfort while walking away from training|Symptoms persisted during a reduced workload|Pain returned during the first session after travel|Reported recurring discomfort during strength work|Symptoms were identified at a scheduled medical review|Discomfort was first reported during a recovery session",
  ),
  arm: reasons(
    "Landed on an outstretched arm|Felt pain bracing after a stumble|Arm trapped briefly underneath the body in a fall|Felt discomfort reaching overhead|Collided with another player while reaching for the ball|Felt pain after a direct blow to the upper limb|Reported discomfort after throwing during warm-ups|Felt pain turning to cushion a fall|Felt a pull reaching across the body|Reported discomfort after sliding along the ground",
    "Fell while carrying equipment and braced with one arm|Felt pain during an overhead lift|Slipped on stairs and caught the fall with one hand|Felt discomfort during resistance-band work|Landed awkwardly on a gym mat|Felt pain reaching overhead to move equipment|Took a blow during an indoor drill|Felt discomfort during a push exercise|Fell from a low step onto the side|Felt discomfort while moving a heavy kit bag",
  ),
  hand: reasons(
    "A hard bounce struck the hand|Fell onto an outstretched hand|A deflected throw hit the fingers|Caught a finger underneath the body in a slide|Jammed a finger against the ground while getting up|Took a direct hit to the wrist|Twisted the hand when bracing for a fall|A collision forced the thumb into an awkward position|Caught the hand against boundary equipment|Reported pain after falling onto a clenched hand",
    "Jammed a finger taking a training throw|Dropped a piece of equipment on the hand|Pinched a finger while moving a net frame|Fell onto a wrist in an indoor session|Caught a thumb awkwardly on a ball basket|Took a hard ball to the hand in the nets|Slipped and braced with a hand on a stair|Felt pain after an awkward grip during strength work|Caught a finger in a kit locker door|Twisted the wrist while shifting practice equipment",
  ),
  legJoint: reasons(
    "Landed off balance after jumping|Twisted while changing direction|Went down after slipping on wet turf|Fell awkwardly stepping across the boundary|Lost footing braking after a sprint|Landed unevenly after stepping around another player|Twisted the leg while recovering from a slide|Went down when a foot caught in the turf|Felt pain after contact in a collision|Felt discomfort turning from a planted foot",
    "Landed awkwardly stepping off a box|Lost footing on uneven ground while walking|Twisted during a shuttle drill|Slipped stepping off a kerb|Landed awkwardly during lateral jumps|Fell while coming down stairs|Went down during a planted change of direction in warm-ups|Lost balance stepping out of a vehicle|Felt pain after catching a foot on training equipment|Landed unevenly during a conditioning circuit",
  ),
  illness: reasons(
    "Reported symptoms when arriving at the ground|Felt unwell during the warm-up|Symptoms appeared while waiting to take the field|Reported feeling ill during a drinks break|Asked for medical assessment between innings|Symptoms became apparent during play|Reported feeling unwell after returning to the dressing room|Symptoms worsened after the match|Felt ill before the toss|Reported symptoms after travelling to the venue",
    "Woke up feeling unwell|Symptoms emerged on a scheduled rest day|Reported symptoms before a gym session|Became unwell while travelling between venues|Symptoms were first reported after returning home|Left a team meeting feeling unwell|Reported symptoms during a recovery session|Symptoms persisted over several days and prompted assessment|Felt unwell before a scheduled nets session|Symptoms became apparent during team travel preparations",
  ),
  head: reasons(
    "Hit the head landing after a dive|Clashed heads with another player|Took a stray throw to the head during the warm-up|Hit the head falling into boundary padding|Was struck by a deflected ball near the boundary|Hit the head on the turf after slipping|Took a blow to the head during an on-field collision|Hit the head falling near the pavilion steps|Was struck by a ball during pre-match drills|Hit the head on boundary equipment after losing footing",
    "Hit the head after slipping on stairs|Took a deflected ball to the head during practice|Clashed heads with a teammate during drills|Hit the head after a fall in the gym|Took a stray ball to the head in the nets|Hit the head falling off a low training platform|Hit the head falling while carrying equipment|Took a blow during a training collision|Hit the head during an accidental fall away from cricket|Hit the head after slipping on a wet changing-room floor",
  ),
} satisfies Record<string, ReasonSet>;

type Family = keyof typeof catalogue;
const additionalReasons: Record<Family, ReasonSet> = {
  impact: reasons(
    "Took a blow from a ball rebounding off the sightscreen frame|Was struck by a ball returning from the stands|Hit a sprinkler cover while sliding|Fell against a low perimeter fence|Was knocked over in a scramble for a loose ball|Took a knock from a teammate’s boot in a fall|Clipped the edge of a dugout seat while coming off|Landed on a protective guard while removing kit|Was hit by a throw that ricocheted off the stumps|Fell while avoiding contact on a narrow walkway",
    "Knocked a limb on a weight rack while spotting a teammate|Fell onto a foam hurdle during an agility drill|Took a blow from a rebound off an indoor wall|Bumped against a trolley while loading luggage|Caught a leg against a bicycle pedal|Fell on a gravel path during a walk|Was struck by a rebound off a catching board|Banged a shin on a transport step|Sustained a knock while clearing a fallen practice screen|Fell against the side of an ice bath",
  ),
  legMuscle: reasons(
    "Felt a pull sidestepping another player|Felt pain hopping over a ground cover|Tightened up after an extended period standing in the sun|Pulled up navigating the slope near the rope|Felt a pull when a foot slid further than expected|Felt pain stepping over a teammate after a fall|Reported discomfort after walking back onto the field following an interval|Felt a pull climbing up a bank to retrieve the ball|Felt discomfort during a change of stride on softer turf|Reported symptoms while straightening a cramped leg at a break",
    "Felt pain during a single-leg strengthening exercise|Pulled up during a pool-based conditioning session|Felt a pull during treadmill intervals|Felt discomfort pedalling uphill on a bike|Felt a twinge catching a misstep on a trail|Pulled up playing a warm-up game of football|Felt discomfort during a heel-raise exercise|Felt tightness on the stairs after a long flight|Pulled up during a timed fitness assessment|Felt a pull while pushing a training sled",
  ),
  torso: reasons(
    "Felt discomfort bracing against a jolt in a collision|Felt a pull returning from a kneeling position|Reported pain after arching to avoid a high ball|Felt discomfort rotating in the follow-up to a catch attempt|Felt a spasm while stretching during an interval|Reported pain carrying protective gear out at a break|Felt a tug after reaching back to steady a teammate|Reported stiffness after a rain delay and restart|Felt discomfort sliding feet first and twisting to stop|Reported pain leaning over the fence to retrieve the ball",
    "Felt pain during a loaded carry|Felt a pull rowing in the gym|Reported stiffness after prolonged sitting during a meeting|Felt discomfort shovelling equipment bags into a vehicle|Felt a spasm while getting dressed|Felt pain swimming during a recovery session|Reported discomfort reaching for luggage in an overhead rack|Felt stiffness after an overnight trip|Felt pain after misjudging a step down from a bus|Felt a pull during a lateral stability exercise",
  ),
  stress: reasons(
    "Staff assessed pain that persisted after a warm-up and rest|Symptoms returned during a second match on a short turnaround|Discomfort increased on harder turf than the previous venue|Reported pain after repeatedly loading the same side in play|Symptoms became apparent after a long interruption and return to the field|Reported persistent discomfort during the pre-match fitness check|Pain increased after moving between different surfaces at the venue|Reported persistent tenderness when the match kit came off|Pain continued through intervals and prompted withdrawal|Symptoms were reviewed after a pattern of recurring match-day discomfort",
    "Symptoms persisted after several sessions on hard indoor surfaces|Reported tenderness while putting on training shoes|Discomfort returned during a gradual build-up from rest|Symptoms continued despite changing practice surfaces|Pain was reassessed when it returned after travel|The medical team reviewed discomfort first noticed on stairs|Symptoms returned after a conditioning test|Pain became noticeable while standing during a team briefing|Persistent tenderness was identified in a follow-up assessment|Reported discomfort after a stretch of sessions without a scheduled rest day",
  ),
  arm: reasons(
    "Felt pain after the arm was pulled back during a collision|Landed sideways on a shoulder while decelerating|Felt a pull reaching backward to stay balanced|Felt discomfort holding the arm up for a prolonged warm-up drill|Caught the arm between body and ground in a slide|Felt pain pushing up from the turf|Reported discomfort after being knocked off balance at the rope|Felt pain after jerking the arm away from an incoming ball|Felt discomfort reaching over the boundary to retrieve equipment|Felt pain trying to regain balance while stepping off the field",
    "Felt pain during a loaded carry at the gym|Felt discomfort during a rowing exercise|Fell from a bicycle and landed on the arm|Felt pain pulling a practice screen into position|Felt discomfort while lifting luggage into a vehicle|Caught the arm awkwardly closing a heavy door|Felt pain during a swim session|Felt discomfort holding a weight at arm’s length|Slipped while moving a bowling machine and landed on the arm|Felt a sharp pull lowering equipment from a high shelf",
  ),
  hand: reasons(
    "Hit the hand against the ground while changing direction in a slide|Caught a finger between two players in a collision|Felt pain gripping a railing after slipping near the pavilion|Struck the knuckles against the perimeter fence|A ball rebounding off a post struck the hand|Wrist bent back trying to steady a teammate|Thumb took a blow during a scramble near the stumps|A finger was trapped under a shoe in a collision|Felt wrist discomfort pushing back up after a dive|Clipped the hand on a boundary trolley retrieving the ball",
    "A ball rebounded off a wall into the fingers|Felt pain bracing against a heavy trolley|Twisted the wrist while lifting a suitcase|A finger was crushed between two stackable benches|Took a knock to the knuckles against a weight rack|Felt pain after losing grip of a resistance band|Thumb bent awkwardly when catching a falling kit bag|Fell off a bicycle and landed on the hand|Hit a wrist against the side of a vehicle while loading gear|Caught the fingers in a folding chair",
  ),
  legJoint: reasons(
    "Twisted while avoiding a teammate in a chase|Landed on the edge of an uneven patch of turf|Foot slipped underneath the body during a fall|Went down while stopping on the incline beyond the rope|Felt pain recovering from a one-legged landing|Fell while stepping over a loose ground cover|Knee buckled trying to regain balance after contact|Turned awkwardly while retrieving a ball from a shallow ditch|Went down stepping backward with a foot planted|Felt sharp pain pushing away from a crouch",
    "Twisted while stepping out of an ice bath|Fell from a bicycle and landed awkwardly|Knee buckled in a single-leg balance exercise|Foot stuck while turning on an indoor surface|Landed awkwardly after hurdling a low training obstacle|Twisted a leg slipping in the changing room|Went down during a warm-up football drill|Felt pain while walking a steep descent|Twisted while catching a misstep on a moving treadmill|Lost balance stepping over a bag in the team area",
  ),
  illness: reasons(
    "Symptoms first appeared after the team arrived for an evening game|Felt unwell preparing to come back on after a weather delay|Reported symptoms to the physio while waiting to go in|Symptoms became apparent during cool-down after play|Felt unwell during a pre-match fitness assessment|Reported symptoms at the ground before changing into kit|Felt unwell while getting ready for the presentation|Symptoms prompted evaluation during a scheduled interval|Felt unwell while departing the ground after the match|Reported symptoms during the team’s pre-match briefing",
    "Reported symptoms while preparing for a scheduled fitness test|Became unwell during an overnight stop|Reported symptoms during a team check-in on a day off|Symptoms were first discussed at a scheduled medical review|Felt unwell before departure for the next venue|Symptoms were reported after an individual training session|Became unwell during a community appearance|Reported symptoms upon returning to the team hotel|An illness developed between the end of a tour and the next training block|Reported symptoms during a home recovery programme",
  ),
  head: reasons(
    "Fell backward while changing direction and hit the head|Hit the head against a low railing while falling|Was hit in the head by a throw rebounding off the stumps|Fell at full speed near the boundary and hit the head|Hit the head after falling over a teammate|Took a head knock when a ball glanced off nearby equipment|Hit the head on a low partition while falling in the dugout|Head struck the ground in a collision during warm-ups|Was struck by a high ball returning from the stands|Fell stepping over a ground cover and hit the head",
    "Hit the head after a fall from a bicycle|Took a deflection off a practice rebound board|Hit the head falling from a low gym box|Collided with a teammate during an agility circuit|Hit the head on a rail after slipping on a transport step|Was struck by a loose ball in a warm-up football game|Hit the head falling on a wet changing-room floor|Took a head knock in a collision during a catching drill|Hit the head slipping near the pool during recovery|Hit the head falling while moving an indoor practice screen",
  ),
};
const familyByInjury: Record<string, Family> = {
  contusion: "impact", "significant-contusion": "impact",
  "muscle-tightness": "legMuscle", "mild-hamstring": "legMuscle", "major-hamstring": "legMuscle",
  "mild-calf": "legMuscle", "major-calf": "legMuscle", "muscle-strain": "legMuscle", "torn-muscle": "legMuscle",
  "mild-side": "torso", "major-side": "torso", "back-spasm": "torso", "lower-back": "torso", "back-disc": "torso",
  "back-stress": "stress", "foot-stress": "stress", "spinal-stress-fracture": "stress", "knee-soreness": "stress",
  "shoulder-soreness": "arm", "shoulder-strain": "arm", "shoulder-dislocation": "arm", "shoulder-reconstruction": "arm",
  "finger-sprain": "hand", "wrist-sprain": "hand", "hand-fracture": "hand", "major-wrist": "hand",
  "mild-ankle": "legJoint", "ankle-ligament": "legJoint", "knee-ligament": "legJoint", "acl-rupture": "legJoint", "achilles-rupture": "legJoint",
  "general-illness": "illness", "stomach-illness": "illness", "severe-viral": "illness", respiratory: "illness", gastrointestinal: "illness",
  concussion: "head",
};

const activityReasons: Partial<Record<Family, Partial<Record<InjuryActivity, readonly string[]>>>> = {
  impact: { batting: ["Was struck on the body while batting"], keeping: ["Took a deflection while keeping wicket"], fielding: ["Took a hard bounce while fielding"] },
  legMuscle: { batting: ["Pulled up running between the wickets", "Felt a pull turning back for another run"], bowling: ["Reported a pull after bowling"], keeping: ["Felt a pull moving across while keeping wicket"] },
  torso: { batting: ["Reported discomfort after batting"], bowling: ["Reported side or back pain after bowling"], keeping: ["Felt discomfort after a stint behind the stumps"] },
  stress: { bowling: ["Reported recurring pain after bowling"], keeping: ["Reported persistent discomfort after keeping wicket"] },
  arm: { bowling: ["Reported shoulder discomfort after bowling"], fielding: ["Reported shoulder pain after fielding"] },
  hand: { batting: ["Reported hand pain after batting"], keeping: ["Reported hand discomfort after keeping wicket"], fielding: ["Reported wrist pain after fielding"] },
  legJoint: { batting: ["Reported joint pain after running between the wickets"], bowling: ["Reported joint pain after bowling"] },
  head: { batting: ["Reported a head injury after batting"], keeping: ["Reported a head injury after keeping wicket"] },
};

export function injuryReasonOptions(conditionId: string, source: "match" | "background", activities: readonly InjuryActivity[] = []): readonly string[] {
  const family = familyByInjury[conditionId];
  if (!family) return ["Circumstances unconfirmed"];
  const base = [...catalogue[family][source], ...additionalReasons[family][source]];
  if (source === "background") return base;
  return [...base, ...Array.from(new Set(activities)).flatMap(activity => activityReasons[family]?.[activity] ?? [])];
}

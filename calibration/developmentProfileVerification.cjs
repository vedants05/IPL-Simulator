const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { PlayerDevelopmentBreakdown } = require("../components/player/PlayerDevelopmentBreakdown");
const { careerAbilityComment, getPlayerCareerStage } = require("../lib/logic/playerCareerStage");
const { developPlayerAfterSeason } = require("../lib/logic/careerLifecycle");

// The standalone calibration runner uses the classic JSX transform.
function render(player) {
  const before = global.React;
  global.React = React;
  try {
    return renderToStaticMarkup(React.createElement(PlayerDevelopmentBreakdown, { player }));
  } finally {
    if (before === undefined) delete global.React;
    else global.React = before;
  }
}
const batter = {
  id: "batter", role: "Batsman", age: 26, isOpener: true, currentBatting: 88,
  potentialBatting: 94, currentBowling: 0, potentialBowling: 0,
};
const bad = { matches: 14, balls: 210, runs: 155, wickets: 0, oversBowled: 0, runsConceded: 0 };
const review = (p, line) => developPlayerAfterSeason(p, line, 2034, "profile");
const restore = p => JSON.parse(JSON.stringify(p));
assert.match(render(batter), /Season factors will appear/);
const setback = review(batter, bad);
const markup = render(setback);
assert.equal(markup, render(restore(setback)));
assert.match(markup, /2034 Development Review/);
assert.match(markup, /Season vs expectations.*Below.*No sample/);
assert.match(careerAbilityComment(setback), /declined/);
assert.notEqual(getPlayerCareerStage(setback, []), "Slowing Down");
const legacy = restore(setback);
delete legacy.careerState.developmentEvidence;
delete legacy.careerState.latestDevelopment;
assert.doesNotMatch(render(legacy), /Season vs expectations/);
assert.match(careerAbilityComment(legacy), /eased/);
const strong = review(batter, { ...bad, balls: 390, runs: 804 });
assert.match(render(strong), /Season vs expectations.*Above/);
assert.match(careerAbilityComment(strong), /improved/);
const brief = review(batter, { ...bad, matches: 4, balls: 42, runs: 112 });
assert.match(render(brief), /Season vs expectations.*Limited/);
const aging = review({ ...batter, age: 38 }, bad);
assert.equal(getPlayerCareerStage(aging, []), "Slowing Down");
console.log("Player profile passed trend, aging, evidence labels, empty records and legacy save rendering.");

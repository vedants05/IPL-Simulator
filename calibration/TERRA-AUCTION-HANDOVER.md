# Terra | Auction finance calibration

Work from the current local tree. Changes are uncommitted on top of b1ab902. Do not reset the tree, use an active save, publish or rebuild Electron. Only push to main if asked. Preserve unrelated tsconfig, logs and outputs. No 500-run revised sample has been run yet.

## Run order

Use PowerShell at the repo root. Keep the machine plugged in and allow the batch to finish. The runner uses Node and installed TypeScript, mocks persistence and fetch and never needs a browser, server, Supabase or credentials. It requires the two local snapshots in tmp. Do not substitute the checked-in league fixture for a matched comparison.

```powershell
npx tsc --noEmit
node scripts/runCalibration.cjs calibration/auctionRecruitmentVerification.cjs
node scripts/runCalibration.cjs calibration/liveAuctionRtmVerification.cjs
node scripts/runCalibration.cjs calibration/openingAuctionRatingsVerification.ts
node scripts/runCalibration.cjs calibration/miniRetentionRecovery.test.ts calibration/miniRetentionWicketsVerification.ts
node calibration/runAuctionBatch.cjs tmp/finance-v1 500 4
node calibration/marketDistribution.cjs tmp/finance-v1/auctions.jsonl tmp/pace500-0.jsonl tmp/pace500-1.jsonl tmp/pace500-2.jsonl tmp/pace500-3.jsonl
```

These are commands to run individually. Inspect exit codes. Poll sessions to completion. To monitor progress count the numbered JSON files in tmp/finance-v1. Four workers take contiguous ranges of 125. Restart with the identical batch command after an interruption. A complete prefix in each range is skipped. Never remove an unfavourable run. Fix failures and use a new directory when code or inputs change. Verify 500 distinct indices 0 through 499, opening funds 30740 lakhs per run, ten plans per run and zero violations. Capture git diff, Node version and manifest with results. The prior logs have no code/input hashes. Matching validates indices, source mode, season and total purse, not historical byte identity. Seeds use 1234567 + 99991 * index. A changed random draw sequence can change later events. These are paired starting seeds, not identical auction trajectories.

Run career separately. The long run includes nine seasons of matches and can take substantial time. The second command below analyses it. The third and fourth are a separate auction-only control.

```powershell
node calibration/runAuctionBatch.cjs tmp/finance-career 1 1 9 matches
node calibration/marketDistribution.cjs tmp/finance-career/auctions.jsonl
node calibration/runAuctionBatch.cjs tmp/finance-control 1 1 9
node calibration/marketDistribution.cjs tmp/finance-control/auctions.jsonl
```

Each season runs the real automatic offseason. GT delegates to the store's automatic workflow. The match driver plays 70 league and four playoff fixtures, uses automatic lineups, default pitches, staff and injuries, then archives stats and advances. It omits interactive decisions, trades, full international calendar and bespoke pitch tuning. It extracts several overview functions at runtime. Check the call sites if page changes break it. Check ages, retirements, reputation, generated players and stat carryover against actual player records before claiming those systems are validated. A single career is a smoke test. Never pool it with opening runs.

## Interpreting reports

Read baseline.json and market-2027.json in the batch directory. Subsequent careers write one market file per season. The summary logs year, runs, mean spend in crore, mean sold, mean overseas sold, mean cheap sales, short squads and count of violations. An analysis failure still writes reports for diagnosis. Individual numbered files retain data in lakhs.

* Prices exclude unsold lots. Percentiles interpolate, SD is population SD. above counts strictly greater than 5/10/15/20/25/30/35/40 Cr. cheap includes exactly 50 lakh. Report aggregate counts and per-auction means separately.
* Player sales arrays store price, unique bidders at 500 lakh or higher, winner, age, potential, total distinct actual bidders, number of clubs naming a focus or specialist, unique bidders at 1000 lakh or higher, ID, role and nationality. First seven fields exist in the prior logs. wars requires two clubs at 5 Cr or more. wars10 requires two at 10 Cr or more. Neither is inferred from final price. Priority is an opening board proxy. Actual bidders exclude silent interested clubs. Never present a budget as a bid.
* Report Avesh Khan, Tushar Deshpande, Deepak Chahar, Nitish Rana, Rahul Tripathi, Sonny Baker, Nahid Rana, Siddharth Joon, Bailapudi Yeswanth, Matheesha Pathirana, Ben Stokes, Nehal Wadhera and Ollie Peake. Check listed counts, name collisions, comparable batters, keepers, spin and all-rounders. Group generated players by ID prefix regen-, role, current ability where available and nationality. Historical files lack IDs in sales so do not compare generated aggregates to empty baseline data.
* clubs gives purse distributions and counts. Compare LSG, KKR and SRH in particular. Review focus wins, unresolved roles, missed primary options, alternatives, opening allocation savings, grade distribution and squad sizes. Savings compare against initial allocations, not the maximum a team would have paid. A missed role may share an alternative with another role. Inspect raw finances before attributing a cause.
* bench is legacy batting-first XI exclusions at 10 Cr or more. rotationExclusions also considers bowling-first and both Impact choices. Inspect excluded records by ID. XI strength divides by eleven, so incomplete mega squads inflate apparent gains. Retained percentage is mean previous squad overlap with the opening board, including the effects of retirements. Opening 2027 has no comparable prior season.
* Check duplicate sales, unsold ownership, contract amounts, cash reconciliation, squad sizes and overseas counts. Inspect supplemental purchases, RTM cards/counteroffers and bid increments separately. The ledger alone cannot establish every intermediate bid was legal. Compare live, pass, skip-set and skip-all from identical isolated snapshots. Check JSON round-trip board equality and identical decisions for committed targets, including after losing a target. Existing tests cover selected cases, not full interactive parity.

## Calibration criteria

Prior 500 mean spend 170.27 Cr, sold 67.87, overseas 20.53, cheap 5.05, size 24.987. Avesh median 3.8 and 22 sales above 10. Deshpande median 2.8 and two above 10. No selected stress runs in natural frequencies. Reference 223.25 Cr, 68 sold, 21 overseas, about 30 cheap. Verify reference completeness and retained deductions before interpreting differences. Do not classify unmatched reference players as unsold.

Provisional ranges only: 215–255 Cr spend, 60–70 sold, 18–23 overseas, 20–32 cheap, highest purchase averaging 25–32 Cr, 20–35% of teams under 2 Cr, 3–10% above 20 Cr. Later mini auctions roughly 50–90 purchases. Compare mega squads separately for excessive minimum-size finishes and financial exhaustion. Report any shortfalls candidly. No player-specific changes, forced wars, spending quotas or price caps.

## Code map and next decisions

* auctionRecruitment.ts builds persistent plans, computes liveOffer from actual contracts, plausible alternatives and rival capacity, and produces reviewPlan. auctionEconomics.ts is the shared expected-price curve. auctionEngine.ts applies the offer once per cached lot and validates bids. Existing saves without finance use the legacy planning path. Assessments persist but legacy valuation scatter can change on reload.
* miniAuctionRetention.ts uses comparable available free agents, risk, tenure and utilisation. gameStore.ts passes prior finishes. Verify one strong and one rebuilding club. RecruitmentReview.tsx displays finances. Retention forecasts cannot know every future release.
* If spending is low, separate clubs missing targets from clubs winning cheaply. Check available alternatives, real bid trails, role demand, surplus and protected focus. If spending is high, check early mega purchases, optional depth and overseas substitutes. Check mispriced base lots before adjusting premiums. Check that original and accelerated sets expose the correct remaining pool. Assess performance on large pools.
* First report evidence to the user for Astra review. Preserve the baseline logs and revised raw data. Record exact sample counts, skipped checks, regressions and remaining gaps. If asked to refine, run matched pilot seeds then a new full batch for the final version.

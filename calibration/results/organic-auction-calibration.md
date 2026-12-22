# Auction calibration

The first 30 opening auctions use the same market seeds as the preserved baseline. A further 3 consecutive seeds test the revised rules independently. The revised opening roster includes the approved change to Uday Saharan’s batting from 66/80 to 73/85, so the paired results capture both roster and bidding changes.

Prices and purses are in ₹ Cr. The [official IPL 2027 auction](https://www.iplt20.com/auction/2027/sold) recorded 68 sales including 21 overseas players and ₹223.25 Cr spent. The reference prices come from the first three columns of the project's [historical comparison](opening-auction-2027.csv). They are used only for reporting. One auction is a point of comparison for a distribution.

## Opening market

| Per auction or club | Previous | Matched | New seeds | All revised |
| --- | --- | --- | --- | --- |
| Auctions | 30 | 30 | 3 | 33 |
| League spend | 225.08 | 218.36 | 204.38 | 217.09 |
| Sales | 57.53 | 66.80 | 67.67 | 66.88 |
| Overseas sales | 20.20 | 22.63 | 23.67 | 22.73 |
| Sales at base | 17.07 | 30.40 | 30.00 | 30.36 |
| Sales at or below 0.50 | 12.87 | 22.07 | 22.00 | 22.06 |
| Sales above 10 | 6.40 | 4.90 | 4.00 | 4.82 |
| Two or more bidders at 10+ | 6.40 | 4.90 | 4.00 | 4.82 |
| Sales at 20+ | 2.13 | 1.80 | 1.33 | 1.76 |
| Average highest price | 29.44 | 28.13 | 30.08 | 28.31 |
| Average closing purse | 8.83 | 9.50 | 10.90 | 9.63 |
| Median closing purse | 7.05 | 8.22 | 9.07 | 8.35 |
| 90th percentile purse | 19.55 | 18.52 | 18.18 | 18.45 |
| Clubs left with at least 10 | 34.7% | 38.3% | 43.3% | 38.8% |
| Clubs left with at least 20 | 8.7% | 8.0% | 6.7% | 7.9% |
| Clubs left with at least 30 | 1.3% | 0.3% | 0.0% | 0.3% |
| Clubs left with less than 2 | 17.7% | 8.3% | 0.0% | 7.6% |
| Clubs naming an all-out target | 43.3% | 31.0% | 36.7% | 31.5% |
| Signings at 10+ outside final rotation | 0.33 | 0.00 | 0.00 | 0.00 |
| Share of 10+ signings outside rotation | 5.1% | 0.0% | 0.0% | 0.0% |
| Average XI rating change | 0.12 | 0.15 | 0.13 | 0.15 |
| Mean absolute price difference | 3.59 | 1.91 | — | 1.91 |

The price difference compares the median when sold with the reference, giving each of the same 39 players equal weight. A player must sell at least once in both matched samples. A dash for the smaller sample means at least one of those players did not sell. The player table also shows how often they sold. Rotation covers both toss plans and their Impact Players. It measures projected selection immediately after the auction.

## Franchises

| Club | Opening | Previous left | Matched left | All revised left | Median | P90 | 20+ left | Avg squad | All-out | Won target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CSK | 34.05 | 11.25 | 8.11 | 8.41 | 7.70 | 15.62 | 3.0% | 24.39 | 75.8% | 48.0% |
| DC | 39.50 | 5.71 | 7.43 | 7.18 | 6.35 | 14.33 | 0.0% | 24.64 | 60.6% | 85.0% |
| GT | 9.05 | 6.39 | 7.06 | 7.05 | 7.65 | 8.14 | 0.0% | 24.88 | 0.0% | — |
| KKR | 41.65 | 14.70 | 11.51 | 12.10 | 12.85 | 21.37 | 12.1% | 24.76 | 0.0% | — |
| LSG | 50.60 | 17.61 | 16.23 | 15.86 | 14.70 | 25.15 | 39.4% | 25.00 | 0.0% | — |
| MI | 32.60 | 8.77 | 12.85 | 12.71 | 15.35 | 21.23 | 21.2% | 24.73 | 0.0% | — |
| PBKS | 24.60 | 6.66 | 6.17 | 6.96 | 6.95 | 13.20 | 0.0% | 24.82 | 84.8% | 10.7% |
| RCB | 14.15 | 4.76 | 5.96 | 6.06 | 5.70 | 11.06 | 0.0% | 24.82 | 0.0% | — |
| RR | 27.05 | 7.13 | 9.86 | 10.07 | 9.75 | 14.93 | 0.0% | 24.85 | 42.4% | 7.1% |
| SRH | 40.15 | 5.34 | 9.86 | 9.91 | 8.90 | 18.66 | 3.0% | 25.00 | 51.5% | 41.2% |

## Continued careers

The final build was checked through 2029 in two careers with 74 simulated IPL matches per season. Opening auctions are excluded from later mini averages. Earlier trials through 2035 exposed recurring high balances in later mini auctions. Those trials used earlier builds and are excluded here. Further long-term testing is needed. The same starting seeds diverge naturally after the first auction, so later seasons compare outcomes across different squads.

| Sample | Auctions | Sold | Spent | Mean left | P90 left | Max left | 20+ left | All-out | Total 10+ out of rotation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Previous mini | 2 | 31.00 | 144.43 | 3.69 | 9.25 | 14.50 | 0.0% | 45.0% | 0 |
| Revised mini | 2 | 35.50 | 129.90 | 4.39 | 9.68 | 20.30 | 5.0% | 65.0% | 0 |
| Previous mega | 2 | 183.50 | 473.27 | 0.17 | 0.28 | 0.80 | 0.0% | 0.0% | 1 |
| Revised mega | 2 | 184.00 | 476.98 | 0.30 | 0.81 | 1.10 | 0.0% | 0.0% | 0 |

### Playing time after a purchase of at least ₹10 Cr

This table uses actual lineups and match statistics during the season following each auction. An Impact Player can appear without starting. Injuries, availability and form can change both counts.

| Auction | Signings | No matches | 7+ matches | Mean appearances | Mean starts |
| --- | --- | --- | --- | --- | --- |
| Opening mini | 10 | 0 | 10 | 13.70 | 13.70 |
| Later mini | 6 | 0 | 6 | 14.67 | 11.83 |
| Mega | 18 | 0 | 17 | 14.00 | 12.67 |

### Later mini auctions with at least ₹20 Cr left

The missed player is the highest recorded ceiling for a rival purchase. A ceiling can be higher than the sale price and still fall short of the next legal bid. A dash means no qualifying offer was captured by the audit.

| Seed | Season | Club | Open | Left | Overseas at start | Bought | In rotation | Squad | Missed player | Ceiling | Sale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 2029 | RR | 31.25 | 20.30 | 6 | 5 | 2 | 24 | Ravi Bishnoi | 22.00 | 22.00 |

## Players

Medians and percentiles include only completed sales. A dash means the player did not register or did not sell in that sample. Selection is the percentage of signings in the team's final rotation. A bidding war here requires at least two franchises to actually bid at ₹10 Cr or higher. The [full player data](organic-auction-players.csv) also include unsold players, bidder counts and the separate samples.

| Player | Reference | Previous | Matched | New seeds | Sold | P10 | Median | P90 | Wars | Selected |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Matheesha Pathirana | 28.00 | 28.13 | 27.63 | 31.25 | 100.0% | 25.55 | 27.75 | 31.25 | 100.0% | 100.0% |
| Sonny Baker | 24.00 | 9.38 | 9.00 | 0.75 | 100.0% | 0.82 | 9.00 | 13.70 | 39.4% | 90.9% |
| Siddharth Joon | 19.75 | 7.63 | 19.25 | 16.00 | 100.0% | 9.95 | 19.00 | 23.35 | 87.9% | 100.0% |
| Bailapudi Yeswanth | 15.25 | 1.15 | 6.63 | 8.00 | 100.0% | 3.88 | 6.75 | 8.20 | 0.0% | 0.0% |
| Nahid Rana | 15.00 | 10.88 | 13.50 | 8.25 | 100.0% | 7.50 | 13.50 | 19.45 | 63.6% | 93.9% |
| Ben Stokes | 14.00 | 11.13 | 16.00 | 15.50 | 100.0% | 12.50 | 15.75 | 20.75 | 90.9% | 100.0% |
| Dan Lawrence | 9.00 | 1.00 | 3.80 | 3.20 | 97.0% | 2.04 | 3.80 | 4.78 | 0.0% | 34.4% |
| James Coles | 7.20 | 1.30 | 8.88 | 8.25 | 100.0% | 4.84 | 8.75 | 9.70 | 0.0% | 0.0% |
| Uday Saharan | 6.40 | — | 5.13 | 4.20 | 100.0% | 3.28 | 5.00 | 7.40 | 0.0% | 0.0% |
| Nehal Wadhera | 6.00 | 11.38 | 11.25 | 11.00 | 100.0% | 4.44 | 11.25 | 18.15 | 66.7% | 87.9% |
| Samant Jakhar | 5.20 | 2.50 | 4.20 | 5.50 | 100.0% | 0.96 | 4.60 | 7.60 | 0.0% | 12.1% |
| Paul Walter | 5.20 | 0.50 | 2.80 | 3.20 | 87.9% | 0.50 | 2.80 | 4.45 | 0.0% | 0.0% |
| Trent Boult | 5.20 | 2.80 | 2.70 | 2.60 | 100.0% | 2.00 | 2.60 | 4.56 | 0.0% | 45.5% |
| Mahli Beardman | 4.40 | 0.85 | 0.75 | 0.75 | 48.5% | 0.75 | 0.75 | 2.55 | 0.0% | 0.0% |
| Deepak Chahar | 4.00 | 3.60 | 4.50 | 3.40 | 100.0% | 3.40 | 4.40 | 5.70 | 0.0% | 97.0% |
| Shai Hope | 3.80 | 17.75 | 4.20 | 4.00 | 100.0% | 3.44 | 4.20 | 5.95 | 0.0% | 100.0% |
| Avesh Khan | 3.20 | 3.40 | 4.40 | 4.00 | 100.0% | 3.60 | 4.40 | 6.20 | 0.0% | 100.0% |
| Tushar Deshpande | 3.20 | 3.40 | 3.90 | 3.80 | 100.0% | 2.84 | 3.80 | 5.45 | 0.0% | 97.0% |
| Anrich Nortje | 3.20 | 2.00 | 2.00 | 2.20 | 87.9% | 2.00 | 2.00 | 4.20 | 0.0% | 0.0% |
| Ravi Singh | 3.20 | 1.90 | 0.80 | 0.85 | 100.0% | 0.35 | 0.80 | 1.00 | 0.0% | 12.1% |
| Akash Deep | 3.20 | 1.60 | 0.75 | 0.75 | 45.5% | 0.75 | 0.75 | 0.75 | 0.0% | 0.0% |
| Abishek Porel | 3.00 | 2.70 | 4.90 | 4.40 | 100.0% | 3.80 | 4.80 | 8.80 | 6.1% | 30.3% |
| Vikalp Tiwari | 2.60 | 12.25 | 3.40 | 3.20 | 100.0% | 1.58 | 3.40 | 6.65 | 3.0% | 100.0% |
| Rachin Ravindra | 2.00 | 7.38 | 3.90 | 4.00 | 100.0% | 3.00 | 4.00 | 5.00 | 0.0% | 75.8% |
| Shimron Hetmyer | 2.00 | 2.60 | 3.80 | 4.00 | 100.0% | 2.00 | 4.00 | 4.80 | 0.0% | 3.0% |
| Tom Curran | 2.00 | 2.00 | 2.00 | 2.00 | 30.3% | 2.00 | 2.00 | 2.00 | 0.0% | 90.0% |
| Spencer Johnson | 2.00 | 1.25 | 1.25 | — | 21.2% | 1.25 | 1.25 | 1.25 | 0.0% | 0.0% |
| Nathan Smith | 2.00 | 1.10 | 0.75 | 0.80 | 63.6% | 0.75 | 0.75 | 0.80 | 0.0% | 0.0% |
| Shahrukh Khan | 1.60 | 1.20 | 0.82 | 0.70 | 100.0% | 0.61 | 0.80 | 1.30 | 0.0% | 18.2% |
| Richard Gleeson | 1.50 | — | — | — | 0.0% | — | — | — | — | — |
| Jaydev Unadkat | 1.00 | 1.70 | 0.75 | 0.80 | 97.0% | 0.75 | 0.75 | 1.59 | 0.0% | 0.0% |
| Sukhdeep Singh Bajwa | 1.00 | 0.30 | 0.30 | — | 3.0% | 0.30 | 0.30 | 0.30 | 0.0% | 0.0% |
| Dushmantha Chameera | 1.00 | — | — | — | 0.0% | — | — | — | — | — |
| Nikhil Chaudhary | 1.00 | — | — | — | 0.0% | — | — | — | — | — |
| Tejasvi Singh Dahiya | 0.80 | 0.75 | 0.35 | 0.50 | 97.0% | 0.30 | 0.35 | 0.70 | 0.0% | 3.1% |
| Shamar Joseph | 0.75 | 1.50 | 1.50 | 1.50 | 51.5% | 1.50 | 1.50 | 1.50 | 0.0% | 0.0% |
| Rahul Tripathi | 0.75 | 6.75 | 1.20 | 1.30 | 100.0% | 1.00 | 1.20 | 2.16 | 0.0% | 100.0% |
| Kartik Chadha | 0.65 | — | — | — | — | — | — | — | — | — |
| Nitish Rana | 0.50 | 4.80 | 2.90 | 3.20 | 100.0% | 2.00 | 3.20 | 5.95 | 0.0% | 57.6% |
| Prashant Veer | 0.30 | 10.13 | 2.20 | 3.60 | 100.0% | 1.30 | 2.40 | 3.56 | 0.0% | 84.8% |
| Aman Hakim Khan | 0.30 | 0.35 | 0.30 | 0.30 | 12.1% | 0.30 | 0.30 | 0.30 | 0.0% | 0.0% |
| Daksh Kamra | 0.30 | 0.35 | 0.30 | 0.30 | 75.8% | 0.30 | 0.30 | 0.30 | 0.0% | 0.0% |
| Emanjot Chahal | 0.30 | — | 0.30 | 0.30 | 63.6% | 0.30 | 0.30 | 0.30 | 0.0% | 0.0% |
| Raj Limbani | 0.30 | 0.30 | 0.30 | 0.30 | 84.8% | 0.30 | 0.30 | 0.30 | 0.0% | 0.0% |
| Sahil Parakh | 0.30 | 0.47 | 0.30 | 0.30 | 100.0% | 0.30 | 0.30 | 0.40 | 0.0% | 0.0% |
| Abhilash Shetty | 0.30 | — | — | — | — | — | — | — | — | — |
| Aryaman Singh | 0.30 | — | — | — | — | — | — | — | — | — |
| Ashwin Hebbar | 0.30 | — | — | — | — | — | — | — | — | — |
| Badal Rawat | 0.30 | — | — | — | — | — | — | — | — | — |
| Divyansh Joshi | 0.30 | — | — | — | — | — | — | — | — | — |
| Jhathavedh Subramanyan | 0.30 | — | — | — | — | — | — | — | — | — |
| JJ Basson | 0.30 | — | — | — | 0.0% | — | — | — | — | — |
| Kartik Yadav | 0.30 | — | — | — | — | — | — | — | — | — |
| Kodimela Himateja | 0.30 | — | — | — | — | — | — | — | — | — |
| Krish Bhagat | 0.30 | — | — | — | — | — | — | — | — | — |
| Manvanth Kumar L | 0.30 | — | — | — | — | — | — | — | — | — |
| Md Kounain Quraishi | 0.30 | — | — | — | — | — | — | — | — | — |
| Navpreet Singh | 0.30 | — | — | — | — | — | — | — | — | — |
| Onkar Tukaram Tarmale | 0.30 | — | — | — | — | — | — | — | — | — |
| Pratyush Kumar | 0.30 | — | — | — | — | — | — | — | — | — |
| Pukhraj Mann | 0.30 | — | — | — | — | — | — | — | — | — |
| Rahul Kumar | 0.30 | — | — | — | — | — | — | — | — | — |
| Rohan Rana | 0.30 | — | — | — | — | — | — | — | — | — |
| Sairaj Patil | 0.30 | — | — | — | — | — | — | — | — | — |
| SDNV Prasad | 0.30 | — | — | — | — | — | — | — | — | — |
| Vivek Shelar | 0.30 | — | — | — | — | — | — | — | — | — |
| Yash Rathod | 0.30 | — | — | — | — | — | — | — | — | — |
| Yudhvir Singh | 0.30 | — | — | — | 0.0% | — | — | — | — | — |
| Wiaan Mulder | — | 1.00 | 3.60 | 3.60 | 100.0% | 2.44 | 3.60 | 4.40 | 0.0% | 0.0% |
| Rehan Ahmed | — | 1.25 | 2.95 | 3.25 | 100.0% | 1.85 | 3.05 | 3.65 | 0.0% | 0.0% |
| Maheesh Theekshana | — | 2.00 | 2.80 | 2.60 | 78.8% | 2.00 | 2.80 | 3.80 | 0.0% | 0.0% |
| Mustafizur Rahman | — | 2.30 | 4.75 | 2.00 | 81.8% | 2.00 | 2.80 | 13.25 | 29.6% | 96.3% |
| Allah Ghazanfar | — | 1.50 | 2.15 | 3.40 | 87.9% | 1.50 | 2.60 | 4.00 | 0.0% | 0.0% |
| Fazalhaq Farooqi | — | 2.40 | 2.00 | 2.10 | 78.8% | 2.00 | 2.00 | 2.30 | 0.0% | 0.0% |
| Gerald Coetzee | — | 2.00 | 2.00 | — | 3.0% | 2.00 | 2.00 | 2.00 | 0.0% | 0.0% |
| Vignesh Puthur | — | 3.40 | 1.55 | 1.60 | 100.0% | 0.30 | 1.60 | 2.76 | 0.0% | 63.6% |


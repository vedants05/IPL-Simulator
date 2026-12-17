"""Compare the same auction seeds against the reviewed opening auction results.
Usage: python calibration/compareAuctionSales.py before.jsonl after.jsonl
"""
import csv
import json
from pathlib import Path
from statistics import mean
import sys

results = Path(__file__).parent / "results"

def read_runs(path):
    with open(path, encoding="utf-8-sig") as src:
        rows = [json.loads(line) for line in src if line.strip()]
    assert rows and len({r["i"] for r in rows}) == len(rows)
    return {r["i"]: r for r in rows}

def stats(runs, name):
    offers = [r["sales"][name][0] for r in runs.values() if name in r["sales"]]
    prices = [x/100 for x in offers if x]
    return [len(offers), len(prices), round(mean(prices),2) if prices else "", max(prices, default="")]

before, after = map(read_runs, sys.argv[1:3])
assert before.keys() == after.keys() and all(before[i]["local"]==after[i]["local"] for i in before)
with (results/"opening-auction-2027.csv").open(encoding="utf-8-sig") as src:
    data = csv.reader(src)
    next(data)
    reference = {r[0]:r[1:3] for r in data}
names = set(reference).union(*(r["sales"] for runs in (before,after) for r in runs.values()))
rows = []
for name in sorted(names):
    status, actual = reference.get(name,["No reference",""])
    old, new = stats(before,name), stats(after,name)
    if not old[0] and not new[0]:
        continue
    def gap(row):
        return round(row[2]-float(actual),2) if actual and row[2] != "" else ""
    rows.append([name,status,actual,*old,*new,gap(old),gap(new)])
rows.sort(key=lambda row: -abs(row[-2] or 0))
with (results/"auction-sale-comparison-2027.csv").open("w",encoding="utf-8-sig",newline="") as dest:
    out = csv.writer(dest)
    out.writerow(["Player","Recorded status","Recorded Cr",*[f"{stage} {metric}" for stage in ["Before","After"] for metric in ["listed","sold","mean sale Cr","maximum Cr"]],"Before gap Cr","After gap Cr"])
    out.writerows(rows)
both = [r for r in rows if r[-1]!="" and r[-2]!=""]
print(len(rows),"names",len(both),"comparable sales. Mean absolute gap (Cr)",*[round(mean(abs(r[i]) for r in both),2) for i in (-2,-1)])
for r in rows[:12]: print(r[0], r[2], r[5], r[9])

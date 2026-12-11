# Backtest of the estimate formulas on the build table (AI cost in USD). Arithmetic only.
from statistics import mean, median

# name, site, pages, srcKB, three.js, fixed, page, fix, total, note
B = [
 ("H&W (after)",        "hw",    6,   50, 0, 0.67, 0.82, 0.00, 1.85, "incl. $0.36 verify steps"),
 ("H&W (fix steps)",    "hw",    6,   49, 0, 0.53, 0.82, 0.40, 2.11, "incl. $0.36 verify steps"),
 ("3d furniture fresh", "3d",   10,  687, 1, 0.62, 5.04, 2.14, 7.80, ""),
 ("Omari Rose",         "omari", 7,  529, 0, 1.16, 2.93, 0.00, 4.09, ""),
 ("omari",              "omari", 7,  529, 0, 0.91, 2.96, 1.15, 5.01, ""),
 ("Omari`",             "omari", 7,  537, 0, 1.03, 2.49, 0.00, 3.52, ""),
 ("WC",                 "wc",   46,  441, 0, 1.37,10.76, 0.00,12.13, ""),
 ("Warriors Council",   "wc",   16,10232, 0, 1.06, 5.66, 1.63, 8.35, ""),
 ("WC1",                "wc",   16,10233, 0, 0.90, 3.94, 0.00, 4.84, ""),
]
def build_part(b): return round(b[8] - b[7], 2)   # total minus fix rounds

def today(p): return (0.30*p, 0.54*p, 0.78*p)

def proposed(p, kb, three, F=0.90, light=0.20, normal=0.40, t3=1.3, thr=15):
    rate = light if kb/p < thr else normal
    return F + p*rate*(t3 if three else 1.0)

def ape(pred, act): return abs(pred-act)/act*100

print("=== A. Today's formula vs the real total (all-in, as it claims) ===")
rows=[]
for b in B:
    lo, mid, hi = today(b[2]); act=b[8]
    inside = lo <= act <= hi
    rows.append((ape(mid,act), inside))
    print(f"{b[0]:20s} p={b[2]:2d} range {lo:5.2f}-{hi:5.2f} mid {mid:5.2f} actual {act:5.2f} midErr {(mid-act)/act*100:+6.1f}%  inside={inside}")
print(f"MAPE mid {mean(r[0] for r in rows):.1f}%  median APE {median(r[0] for r in rows):.1f}%  inside {sum(r[1] for r in rows)}/{len(rows)}  range width hi/lo = {0.78/0.30:.2f}x")

print("\n=== B. Proposed formula, build part (no fix rounds) ===")
rows=[]; ratios=[]
for b in B:
    pred = proposed(b[2], b[3], b[4]); act = build_part(b)
    rows.append(ape(pred,act)); ratios.append(act/pred)
    print(f"{b[0]:20s} pred {pred:5.2f} actual build {act:5.2f} err {(pred-act)/act*100:+6.1f}%  actual/pred {act/pred:.2f}")
print(f"MAPE {mean(rows):.1f}%  median APE {median(rows):.1f}%  max actual/pred {max(ratios):.2f}  min {min(ratios):.2f}")

print("\n=== B2. Today's midpoint vs the build part (for a like-for-like view) ===")
rows=[]
for b in B:
    lo, mid, hi = today(b[2]); act = build_part(b)
    rows.append((ape(mid,act), lo<=act<=hi))
print(f"MAPE {mean(r[0] for r in rows):.1f}%  median {median(r[0] for r in rows):.1f}%  inside {sum(r[1] for r in rows)}/{len(rows)}")

print("\n=== C. Proposed, all-in: likely = build x1.15, at most = build x1.6 ===")
rows=[]; cover=0
for b in B:
    base = proposed(b[2], b[3], b[4]); likely = base*1.15; most = base*1.6; act=b[8]
    rows.append(ape(likely,act)); cover += act <= most
    print(f"{b[0]:20s} likely {likely:5.2f} at most {most:5.2f} actual {act:5.2f} err {(likely-act)/act*100:+6.1f}%  under at-most={act<=most}")
print(f"MAPE {mean(rows):.1f}%  median APE {median(rows):.1f}%  under at-most {cover}/{len(B)}  width at-most/likely = {1.6/1.15:.2f}x")

print("\n=== D. Leave one site out (refit the numbers without that site) ===")
sites = ["hw","3d","omari","wc"]
allr=[]
for s in sites:
    tr = [b for b in B if b[1]!=s]; te=[b for b in B if b[1]==s]
    F = mean(b[5] for b in tr)
    lt = [b for b in tr if b[3]/b[2] < 15]; nm=[b for b in tr if b[3]/b[2] >= 15 and not b[4]]; th=[b for b in tr if b[4]]
    normal = sum(b[6] for b in nm)/sum(b[2] for b in nm) if nm else None
    light  = sum(b[6] for b in lt)/sum(b[2] for b in lt) if lt else None
    if normal is None: normal = 0.40
    if light is None: light = normal   # no light site left: no discount known
    t3 = (sum(b[6] for b in th)/sum(b[2] for b in th))/normal if th else 1.0   # no 3D site left: no factor known
    for b in te:
        pred = proposed(b[2], b[3], b[4], F=F, light=light, normal=normal, t3=t3); act=build_part(b)
        allr.append(ape(pred,act))
        print(f"hold out {s:5s} F={F:.2f} light={light:.3f} normal={normal:.3f} 3D x{t3:.2f} | {b[0]:20s} pred {pred:5.2f} actual {act:5.2f} err {(pred-act)/act*100:+6.1f}%")
print(f"LOSO MAPE {mean(allr):.1f}%  median APE {median(allr):.1f}%")

print("\n=== E. Simplest model, leave one site out: build = F + r x pages ===")
allr=[]
for s in sites:
    tr = [b for b in B if b[1]!=s]; te=[b for b in B if b[1]==s]
    F = mean(b[5] for b in tr); r = sum(b[6] for b in tr)/sum(b[2] for b in tr)
    for b in te:
        pred = F + r*b[2]; act=build_part(b); allr.append(ape(pred,act))
        print(f"hold out {s:5s} F={F:.2f} r={r:.3f} | {b[0]:20s} pred {pred:5.2f} actual {act:5.2f} err {(pred-act)/act*100:+6.1f}%")
print(f"LOSO MAPE {mean(allr):.1f}%  median APE {median(allr):.1f}%")

print("\n=== F. Noise floor: the same site run again (build part) ===")
for s,label in (("omari","Omari x3"),("hw","H&W x2")):
    v=[build_part(b) for b in B if b[1]==s]; m=mean(v)
    print(label, v, f"mean {m:.2f} spread {min(v)/m-1:+.0%} to {max(v)/m-1:+.0%}")
v=[6.72,4.84]; m=mean(v); print("Warriors x2", v, f"mean {m:.2f} spread {min(v)/m-1:+.0%} to {max(v)/m-1:+.0%}")
print("\n=== G. Fix rounds as share of the build part (builds with a real check) ===")
for n,bp,fx in (("H&W fix steps",1.71,0.40),("3d fresh",5.66,2.14),("omari",3.87,1.15),("Warriors",6.72,1.63),("Omari Rose",4.09,0),("WC",12.13,0),("3d old",7.83,11.65),("cinamtic old",8.67,4.35)):
    print(f"{n:15s} fix {fx:5.2f} = {fx/bp*100:5.1f}% of build")
print("\nfixed part: mean all 9 =", round(mean(b[5] for b in B),3), " first 3 (to Dec 2) =", round(mean(b[5] for b in B[:3]),3), " later 6 =", round(mean(b[5] for b in B[3:]),3))
print("per page:", [(b[0], round(b[6]/b[2],3)) for b in B])

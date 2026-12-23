"""Holt Euro-Kurse für die ISINs aus etf-liste.json und schreibt seite/kurse.json."""
import datetime, json, pathlib, sys, time, urllib.parse, urllib.request
from zoneinfo import ZoneInfo

def get(url):
    for i in range(3):
        try:
            r = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
            return json.load(urllib.request.urlopen(r, timeout=20))
        except Exception as e:
            err = e
            time.sleep(3 * (i + 1))
    raise err

Y = "https://query1.finance.yahoo.com"

def chart(sym):
    m = get(f"{Y}/v8/finance/chart/{urllib.parse.quote(sym)}?range=5d&interval=1d")["chart"]["result"][0]["meta"]
    if time.time() - m["regularMarketTime"] > 10 * 86400:
        raise ValueError("Kurs veraltet")
    change = m.get("fulldayChange")
    return m, (m["regularMarketPrice"] - change if change is not None else None)

def stock(h):
    cands = [h["feed"]] if h.get("feed") else []
    if not cands:
        q = get(f"{Y}/v1/finance/search?q={urllib.parse.quote(h.get('sym') or h['name'])}&quotesCount=10&newsCount=0")["quotes"]
        s = [x["symbol"] for x in q if x.get("symbol")]
        s += [x.split(".")[0] + ".DE" for x in s]
        cands = sorted(dict.fromkeys(s), key=lambda x: not x.endswith(".DE"))
    for c in cands:
        try:
            meta, prev = chart(c)
        except Exception:
            continue
        if meta.get("currency") == "EUR":
            return dict(price=meta["regularMarketPrice"], prev=prev, feed=c, marketTime=meta["regularMarketTime"] * 1000)
    raise ValueError("kein Euro-Kurs gefunden: " + ", ".join(cands))

def weekly(feed):
    """Wochenkurse der letzten 6 Monate, ältester zuerst"""
    m = get(f"{Y}/v8/finance/chart/{urllib.parse.quote(feed)}?range=6mo&interval=1d")["chart"]["result"][0]
    days = [(t * 1000, c) for t, c in zip(m["timestamp"], m["indicators"]["quote"][0]["close"]) if c]
    p, t = [], days[0][0]
    while t <= days[-1][0]:
        p.append((t, [c for d, c in days if d <= t][-1]))
        t += 7 * 86400000
    p = [x for x in p if x[0] < time.time() * 1000 - 3 * 86400000]
    start = datetime.datetime.fromtimestamp(p[0][0] / 1000, ZoneInfo("Europe/Berlin")).strftime("%Y-%m-%d")
    return dict(start=start, at=int(time.time() * 1000), p=[float(f"{c:.5g}") for _, c in p])

root = pathlib.Path(__file__).resolve().parent.parent
target = root / "seite" / "kurse.json"
known = {"IE00BK5BQT80": "VWCE.DE"}
old = json.loads(target.read_text())["kurse"] if target.exists() else {}
new, ok = {}, 0
isins = [i.strip().upper() for i in json.loads((root / "etf-liste.json").read_text())]
for isin in isins:
    try:
        k = stock({"sym": isin, "name": isin, "feed": old.get(isin, {}).get("feed") or known.get(isin)})
        k["priceAt"] = k.pop("marketTime")
        try:
            k["hist"] = weekly(k["feed"])
        except Exception as e:
            print(isin, "Verlauf:", e)
            if old.get(isin, {}).get("hist"):
                k["hist"] = old[isin]["hist"]
        new[isin] = k
        ok += 1
    except Exception as e:
        print(isin, "kein neuer Kurs:", e)
        if isin in old:
            new[isin] = old[isin]
target.write_text(json.dumps({"kurse": new}, indent=1) + "\n")
print(ok, "von", len(isins), "Kursen aktualisiert")

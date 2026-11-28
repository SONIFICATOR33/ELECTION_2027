"""Append the Friday PrésiTracker reference used by the weekly game."""
import concurrent.futures
import datetime as dt
import json
import re
import urllib.request
from html import unescape
from pathlib import Path
from zoneinfo import ZoneInfo

SITE = 'https://presitracker.fr/'
PARIS = ZoneInfo('Europe/Paris')
FIRST = dt.date(2026, 11, 27)
FILE = Path(__file__).resolve().parents[1] / 'data/weekly-polls.json'


def read(path):
    with urllib.request.urlopen(SITE + path, timeout=25) as response:
        return response.read().decode()


def candidate(entry):
    slug, label = entry
    page = read('candidats/' + slug + '.html')
    lede = re.search(r'<p class="candidate-lede">(.*?)</p>', page, re.S)
    match = re.search(r'Au (.+?), .*? en moyenne ([\d,]+)\s*%', unescape(lede[1])) if lede else None
    if not match:
        return None
    return {'id': slug, 'name': unescape(label), 'value': float(match[2].replace(',', '.')), 'asOf': match[1]}


def run():
    now = dt.datetime.now(PARIS)
    friday = now.date() - dt.timedelta(days=(now.weekday() - 4) % 7)
    if friday == now.date() and now.hour < 9:
        return
    week = str((friday - FIRST).days // 7)
    data = json.loads(FILE.read_text()) if FILE.exists() else {}
    if week in data or friday > dt.date(2027, 4, 16):
        return
    if now.date() != friday and week != '0':
        raise RuntimeError('Une référence manquée doit être reconstituée à partir des chiffres du vendredi.')
    links = re.findall(r'class="candidate-link"[^>]+href="candidats/([a-z0-9-]+)\.html">([^<]+)</a>', read(''))
    if len(links) < 10:
        raise ValueError('Liste PrésiTracker incomplète')
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        rows = list(pool.map(candidate, dict(links).items()))
    if any(row is None for row in rows[:10]):
        raise ValueError('Le top 10 est incomplet.')
    rows = [row for row in rows if row is not None]
    rows.sort(key=lambda row: -row['value'])
    data[week] = {'friday': friday.isoformat(), 'source': SITE, 'candidates': rows}
    FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    run()

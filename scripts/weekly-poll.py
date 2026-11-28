"""Archive Sunday's baseline and Friday's result for the weekly game (Paris time)."""
import concurrent.futures
import datetime as dt
import json
import math
import re
import urllib.request
from html import unescape
from pathlib import Path
from zoneinfo import ZoneInfo

SITE = 'https://presitracker.fr/'
PARIS = ZoneInfo('Europe/Paris')
FIRST_SUNDAY = dt.date(2026, 11, 29)
LAST_WEEK = 19
FILE = Path(__file__).resolve().parents[1] / 'data/weekly-polls.json'
MAX_DELAY = dt.timedelta(hours=1)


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


def capture_slot(now):
    """Late retries retain their original slot, never invent a missed baseline."""
    now = now.astimezone(PARIS)
    if now.weekday() == 6 and (now.hour, now.minute) >= (23, 59):
        sunday, phase = now.date(), 'opening'
    elif now.weekday() == 0:
        sunday, phase = now.date() - dt.timedelta(days=1), 'opening'
    elif now.weekday() == 4 and now.hour >= 20:
        sunday, phase = now.date() - dt.timedelta(days=5), 'closing'
    else:
        return None
    week = (sunday - FIRST_SUNDAY).days // 7
    if not 0 <= week <= LAST_WEEK:
        return None
    date = sunday if phase == 'opening' else sunday + dt.timedelta(days=5)
    time = dt.time(23, 59) if phase == 'opening' else dt.time(20)
    return str(week), phase, dt.datetime.combine(date, time, PARIS)


def validate_rows(rows, required=()):
    ids = [row['id'] for row in rows]
    if len(rows) < 10 or len(ids) != len(set(ids)):
        raise ValueError('Le relevé doit contenir au moins dix candidats distincts.')
    if any(not isinstance(row.get('value'), (int, float)) or isinstance(row['value'], bool)
           or not math.isfinite(row['value']) or not 0 <= row['value'] <= 100 for row in rows):
        raise ValueError('Moyenne invalide dans le relevé.')
    missing = set(required) - set(ids)
    if missing:
        raise ValueError('Candidats de la manche manquants : ' + ', '.join(sorted(missing)))


def fetch_rows(roster):
    links = dict(re.findall(r'class="candidate-link"[^>]+href="candidats/([a-z0-9-]+)\.html">([^<]+)</a>', read('')))
    if len(links) < 10:
        raise ValueError('Liste PrésiTracker incomplète')
    required = set(list(links)[:10]) | {row['id'] for row in roster}
    # A candidate leaving the homepage/top 10 still belongs to the frozen round.
    for row in roster:
        if not re.fullmatch(r'[a-z0-9-]{1,80}', row['id']):
            raise ValueError('Identifiant candidat invalide')
        links.setdefault(row['id'], row['name'])
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        rows = [row for row in pool.map(candidate, links.items()) if row is not None]
    validate_rows(rows, required)
    return sorted(rows, key=lambda row: -row['value'])


def run(now=None, file=FILE, fetch=fetch_rows):
    now = (now or dt.datetime.now(PARIS)).astimezone(PARIS)
    slot = capture_slot(now)
    if slot is None:
        print('Aucun relevé prévu à cette heure.')
        return False
    week, phase, scheduled = slot
    data = json.loads(file.read_text())
    if data.get(week, {}).get(phase):
        print(f'Relevé {week}/{phase} déjà archivé, conservé sans modification.')
        return False
    if now - scheduled > MAX_DELAY:
        raise RuntimeError('Relevé manqué : utiliser une archive vérifiable de la date prévue, pas les chiffres actuels.')
    if week not in data or len(data[week].get('candidates', [])) < 10:
        raise ValueError('La liste des dix candidats de cette manche manque.')
    roster = data[week]['candidates'][:10]
    rows = fetch(roster)
    validate_rows(rows, [row['id'] for row in roster])
    snapshot = {'source': SITE, 'scheduledAt': scheduled.isoformat(),
                'capturedAt': now.isoformat(), 'candidates': rows}
    data[week][phase] = snapshot
    if phase == 'opening' and int(week) < LAST_WEEK:
        following = str(int(week) + 1)
        if following not in data:
            data[following] = {'source': SITE, 'selectedAt': now.isoformat(), 'candidates': rows}
    temporary = file.with_suffix(file.suffix + '.tmp')
    temporary.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    temporary.replace(file)
    print(f'Relevé {week}/{phase} archivé : {len(rows)} candidats.')
    return True


if __name__ == '__main__':
    run()

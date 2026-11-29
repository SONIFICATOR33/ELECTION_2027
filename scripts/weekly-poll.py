"""Archive Sunday's baseline and Friday's result for the weekly game (Paris time)."""
import argparse
import concurrent.futures
import datetime as dt
import gzip
import hashlib
import json
import math
import os
import re
import threading
import uuid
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
ARCHIVES = FILE.parent / 'weekly-archives'


def read(path):
    with urllib.request.urlopen(SITE + path, timeout=25) as response:
        return response.read().decode()


class Evidence:
    """Save the exact response bytes before parsing; no reconstruction of past pages."""
    def __init__(self, directory, week, phase, scheduled, clock=None):
        self.clock = clock or (lambda: dt.datetime.now(PARIS))
        started = self.clock()
        self.directory = Path(directory) / f'{week}-{phase}' / (started.strftime('%Y%m%dT%H%M%S%f%z') + '-' + uuid.uuid4().hex[:8])
        self.directory.mkdir(parents=True)
        self.lock = threading.Lock()
        self.manifest = {'week': week, 'phase': phase, 'scheduledAt': scheduled.isoformat(),
                         'startedAt': started.isoformat(), 'status': 'collecting', 'pages': []}
        self.save()

    def save(self):
        target = self.directory / 'manifest.json'
        temporary = target.with_suffix('.tmp')
        temporary.write_text(json.dumps(self.manifest, ensure_ascii=False, indent=2) + '\n')
        temporary.replace(target)

    def read(self, path):
        url = SITE + path
        record = {'url': url, 'requestedAt': self.clock().isoformat()}
        try:
            with urllib.request.urlopen(url, timeout=25) as response:
                raw = response.read()
                record.update({'capturedAt': self.clock().isoformat(), 'status': response.status,
                               'sha256': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw)})
            filename = (path.replace('/', '_') or 'index.html') + '.gz'
            (self.directory / filename).write_bytes(gzip.compress(raw, mtime=0))
            record['file'] = filename
            return raw.decode('utf-8')
        except Exception as error:
            record['error'] = str(error)
            raise
        finally:
            with self.lock:
                self.manifest['pages'].append(record)
                self.save()

    def finish(self, status, error=None):
        self.manifest.update(status=status, finishedAt=self.clock().isoformat())
        if error:
            self.manifest['error'] = str(error)
        self.save()


def candidate(entry, reader=None):
    slug, label = entry
    page = (reader or read)('candidats/' + slug + '.html')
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


def fetch_rows(roster, reader=None):
    reader = reader or read
    links = dict(re.findall(r'class="candidate-link"[^>]+href="candidats/([a-z0-9-]+)\.html">([^<]+)</a>', reader('')))
    if len(links) < 10:
        raise ValueError('Liste PrésiTracker incomplète')
    required = set(list(links)[:10]) | {row['id'] for row in roster}
    # A candidate leaving the homepage/top 10 still belongs to the frozen round.
    for row in roster:
        if not re.fullmatch(r'[a-z0-9-]{1,80}', row['id']):
            raise ValueError('Identifiant candidat invalide')
        links.setdefault(row['id'], row['name'])
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        rows = [row for row in pool.map(lambda entry: candidate(entry, reader), links.items()) if row is not None]
    validate_rows(rows, required)
    return sorted(rows, key=lambda row: -row['value'])


def run(now=None, file=FILE, fetch=None, archives=None, clock=None):
    # Tests may supply a fixed clock; production always records the actual end of collection.
    clock = clock or ((lambda: now) if now is not None else (lambda: dt.datetime.now(PARIS)))
    now = clock().astimezone(PARIS)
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
    evidence = Evidence(archives or file.parent / 'weekly-archives', week, phase, scheduled, clock) if fetch is None else None
    if evidence and os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            output.write(f'evidence={evidence.directory}\n')
    try:
        rows = fetch(roster) if fetch is not None else fetch_rows(roster, evidence.read)
        validate_rows(rows, [row['id'] for row in roster])
        finished = clock().astimezone(PARIS)
        if finished - scheduled > MAX_DELAY:
            raise RuntimeError('Collecte terminée hors délai : sources conservées, aucun relevé validé.')
        snapshot = {'source': SITE, 'scheduledAt': scheduled.isoformat(),
                    'capturedAt': finished.isoformat(), 'candidates': rows}
        if evidence:
            evidence.finish('validated')
            snapshot['evidence'] = str((evidence.directory / 'manifest.json').relative_to(file.parent.parent))
        data[week][phase] = snapshot
        if phase == 'opening' and int(week) < LAST_WEEK:
            following = str(int(week) + 1)
            if following not in data:
                data[following] = {'source': SITE, 'selectedAt': finished.isoformat(), 'candidates': rows}
        temporary = file.with_suffix(file.suffix + '.tmp')
        temporary.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
        temporary.replace(file)
    except Exception as error:
        if evidence:
            evidence.finish('failed', error)
        raise
    print(f'Relevé {week}/{phase} archivé : {len(rows)} candidats.')
    return True


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Vérifier le créneau attendu sans télécharger de nouvelles moyennes.')
    args = parser.parse_args()
    slot = capture_slot(dt.datetime.now(PARIS))
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            output.write('active=' + str(slot is not None).lower() + '\n')
            output.write('slot=' + (f'{slot[0]}/{slot[1]}' if slot else 'hors-creneau') + '\n')
    if args.check:
        if slot and not json.loads(FILE.read_text()).get(slot[0], {}).get(slot[1]):
            raise RuntimeError(f'Relevé {slot[0]}/{slot[1]} absent.')
        print('Créneau vérifié, aucune collecte effectuée.')
    else:
        run()

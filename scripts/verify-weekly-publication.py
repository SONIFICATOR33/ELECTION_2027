"""Check the expected weekly slot on Pages, including its raw evidence manifest."""
import argparse
import datetime as dt
import hashlib
import importlib.util
import json
from pathlib import Path
import time
import urllib.request

spec = importlib.util.spec_from_file_location('weekly_poll', Path(__file__).with_name('weekly-poll.py'))
poll = importlib.util.module_from_spec(spec)
spec.loader.exec_module(poll)
SITE = 'https://sonificator33.github.io/ELECTION_2027/'


def verify(expected, live, slot):
    if slot is None:
        return
    week, phase, _ = slot
    snapshot = expected.get(week, {}).get(phase)
    if not snapshot:
        raise ValueError(f'Relevé {week}/{phase} absent du dépôt.')
    if live.get(week, {}).get(phase) != snapshot:
        raise ValueError(f'Relevé {week}/{phase} non publié sur Pages.')
    if live[week]['candidates'] != expected[week]['candidates']:
        raise ValueError('Liste de la manche différente sur Pages.')
    following = str(int(week) + 1)
    if phase == 'opening' and following in expected and live.get(following, {}).get('candidates') != expected[following]['candidates']:
        raise ValueError('Liste de la manche suivante non publiée.')


def read_url(path):
    with urllib.request.urlopen(SITE + path + '?verification=' + str(time.time_ns()), timeout=20) as response:
        return response.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--attempts', type=int, default=1)
    args = parser.parse_args()
    slot = poll.capture_slot(dt.datetime.now(poll.PARIS))
    expected = json.loads(poll.FILE.read_text())
    if slot is None:
        print('Aucun créneau à contrôler.')
        return
    snapshot = expected.get(slot[0], {}).get(slot[1])
    if not snapshot:
        raise RuntimeError('Relevé attendu absent : ne pas inventer de résultat.')
    for attempt in range(args.attempts):
        try:
            verify(expected, json.loads(read_url('data/weekly-polls.json')), slot)
            evidence = snapshot.get('evidence')
            if evidence:
                if hashlib.sha256(read_url(evidence)).digest() != hashlib.sha256(Path(evidence).read_bytes()).digest():
                    raise ValueError('Preuve publiée différente de celle du dépôt.')
            print(f'Relevé {slot[0]}/{slot[1]}, liste et preuve vérifiés sur GitHub Pages.')
            return
        except Exception as error:
            print(str(error), flush=True)
            if attempt + 1 == args.attempts:
                raise
            time.sleep(15)


if __name__ == '__main__':
    main()

"""Publish only new weekly snapshots and evidence; never overwrite a winning writer."""
import copy
import json
import os
from pathlib import Path
import subprocess
import tempfile

FILE = 'data/weekly-polls.json'
ARCHIVES = 'data/weekly-archives'


def merge_rounds(base, pending, remote):
    merged = copy.deepcopy(remote)
    accepted = set()
    for week, value in pending.items():
        previous = base.get(week, {})
        for phase in ('opening', 'closing'):
            snapshot = value.get(phase)
            if snapshot == previous.get(phase) or snapshot is None:
                continue
            if previous.get(phase):
                raise ValueError('Un relevé existant ne peut pas être remplacé.')
            target = merged.get(week)
            if target is None or target['candidates'][:10] != value['candidates'][:10]:
                raise ValueError('La liste figée a changé : publication arrêtée.')
            if target.get(phase):
                print(f'{week}/{phase} déjà publié : conservation du premier relevé.')
                continue
            target[phase] = copy.deepcopy(snapshot)
            if phase == 'opening':
                accepted.add(week)
    for week, value in pending.items():
        if week not in base and week not in merged and str(int(week) - 1) in accepted:
            merged[week] = copy.deepcopy(value)
    return merged


def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()


def main():
    base = json.loads(git('show', 'HEAD:' + FILE))
    pending = json.loads(Path(FILE).read_text())
    # Preserve evidence outside the checkout while retrying a rejected push.
    archive_files = git('ls-files', '--others', '--exclude-standard', ARCHIVES).splitlines()
    with tempfile.TemporaryDirectory() as temp:
        for name in archive_files:
            copy_to = Path(temp) / name
            copy_to.parent.mkdir(parents=True, exist_ok=True)
            copy_to.write_bytes(Path(name).read_bytes())
        git('restore', '--', FILE)
        for attempt in range(3):
            git('fetch', 'origin', 'main')
            git('checkout', '--detach', 'origin/main')
            remote = json.loads(Path(FILE).read_text())
            merged = merge_rounds(base, pending, remote)
            if merged != remote:
                Path(FILE).write_text(json.dumps(merged, ensure_ascii=False, indent=2) + '\n')
            for name in archive_files:
                target = Path(name)
                content = (Path(temp) / name).read_bytes()
                if target.exists() and target.read_bytes() != content:
                    raise ValueError('Une archive existante ne peut pas être écrasée.')
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
            git('add', '--', FILE)
            if Path(ARCHIVES).exists():
                git('add', '--', ARCHIVES)
            if not git('diff', '--cached', '--name-only'):
                print('Aucune nouvelle donnée à publier.')
                return
            subprocess.run(['node', '--test', *map(str, sorted(Path('tests').glob('*.test.mjs')))], check=True)
            subprocess.run(['python', '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_weekly*.py'], check=True)
            git('diff', '--cached', '--check')
            git('commit', '-m', 'Archiver le relevé hebdomadaire et ses preuves')
            result = subprocess.run(['git', 'push', 'origin', 'HEAD:main'])
            if result.returncode == 0:
                print('Relevé et preuves publiés dans main.')
                return
        raise RuntimeError('Publication concurrente ou accès refusé : preuves conservées dans les artefacts du workflow.')


if __name__ == '__main__':
    main()

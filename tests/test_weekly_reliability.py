import copy
import datetime as dt
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).resolve().parents[1] / 'scripts' / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

poll = load('poll', 'weekly-poll.py')
publish = load('publish', 'publish-weekly.py')
publication = load('publication', 'verify-weekly-publication.py')
NOW = dt.datetime.fromisoformat('2026-11-30T00:02:00+01:00')
ROWS = [{'id': f'person-{i}', 'name': f'Person {i}', 'value': 20-i, 'asOf': '29 novembre 2026'} for i in range(10)]


class Response(io.BytesIO):
    status = 200


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.file = self.root / 'data' / 'weekly-polls.json'
        self.file.parent.mkdir()
        self.file.write_text(json.dumps({'0': {'source': poll.SITE, 'candidates': ROWS}}))

    def page(self, url, timeout):
        if url == poll.SITE:
            return Response(''.join(f'<a class="candidate-link" href="candidats/{r["id"]}.html">{r["name"]}</a>' for r in ROWS).encode())
        return Response('<p class="candidate-lede">Au 29 novembre 2026, cette personne est en moyenne 10,5 %</p>'.encode())

    def test_success_preserves_exact_bytes_and_links_the_evidence(self):
        with patch.object(poll.urllib.request, 'urlopen', side_effect=self.page):
            self.assertTrue(poll.run(NOW, self.file))
        data = json.loads(self.file.read_text())
        snapshot = data['0']['opening']
        manifest = json.loads((self.root / snapshot['evidence']).read_text())
        self.assertEqual(manifest['status'], 'validated')
        self.assertEqual(len(manifest['pages']), 11)
        self.assertEqual(data['0']['candidates'], ROWS)
        for page in manifest['pages']:
            raw = gzip.decompress((self.root / snapshot['evidence']).parent.joinpath(page['file']).read_bytes())
            self.assertEqual(hashlib.sha256(raw).hexdigest(), page['sha256'])
            self.assertEqual(page['capturedAt'], NOW.isoformat())
        before = self.file.read_bytes()
        with patch.object(poll.urllib.request, 'urlopen', side_effect=AssertionError('no refetch')):
            self.assertFalse(poll.run(NOW, self.file))
        self.assertEqual(self.file.read_bytes(), before)

    def test_parse_failure_keeps_raw_pages_and_does_not_write_snapshot(self):
        before = self.file.read_bytes()
        with patch.object(poll.urllib.request, 'urlopen', return_value=Response(b'<html>site changed</html>')):
            with self.assertRaises(ValueError):
                poll.run(NOW, self.file)
        manifest_path = next(self.file.parent.glob('weekly-archives/*/*/manifest.json'))
        manifest = json.loads(manifest_path.read_text())
        self.assertEqual(manifest['status'], 'failed')
        self.assertEqual(gzip.decompress(manifest_path.with_name('index.html.gz').read_bytes()), b'<html>site changed</html>')
        self.assertEqual(self.file.read_bytes(), before)

    def test_network_failure_is_recorded_without_creating_points(self):
        with patch.object(poll.urllib.request, 'urlopen', side_effect=TimeoutError('network timeout')):
            with self.assertRaises(TimeoutError):
                poll.run(NOW, self.file)
        manifest = json.loads(next(self.file.parent.glob('weekly-archives/*/*/manifest.json')).read_text())
        self.assertEqual(manifest['pages'][0]['error'], 'network timeout')
        self.assertNotIn('opening', json.loads(self.file.read_text())['0'])

    def test_collection_finishing_outside_window_is_rejected(self):
        before = self.file.read_bytes()
        moments = iter([NOW, dt.datetime.fromisoformat('2026-11-30T01:00:00+01:00')])
        with self.assertRaisesRegex(RuntimeError, 'hors délai'):
            poll.run(file=self.file, fetch=lambda roster: ROWS, clock=lambda: next(moments))
        self.assertEqual(self.file.read_bytes(), before)

    def test_late_capture_never_downloads_current_pages(self):
        with patch.object(poll.urllib.request, 'urlopen', side_effect=AssertionError('no late fetch')):
            with self.assertRaisesRegex(RuntimeError, 'Relevé manqué'):
                poll.run(dt.datetime.fromisoformat('2026-11-30T01:07:00+01:00'), self.file)


class ConcurrentPublicationTests(unittest.TestCase):
    def setUp(self):
        self.base = {'0': {'source': poll.SITE, 'candidates': ROWS}}
        self.pending = copy.deepcopy(self.base)
        self.pending['0']['opening'] = {'source': poll.SITE, 'capturedAt': NOW.isoformat(), 'candidates': ROWS}
        self.pending['1'] = {'source': poll.SITE, 'candidates': ROWS}

    def test_new_capture_merges_without_overwriting_remote_metadata(self):
        remote = copy.deepcopy(self.base)
        remote['0']['note'] = 'Concurrent unrelated edit'
        result = publish.merge_rounds(self.base, self.pending, remote)
        self.assertEqual(result['0']['note'], remote['0']['note'])
        self.assertEqual(result['0']['opening'], self.pending['0']['opening'])
        self.assertIn('1', result)
        self.assertNotIn('opening', remote['0'])

    def test_first_published_capture_and_next_roster_win(self):
        remote = copy.deepcopy(self.pending)
        remote['0']['opening']['capturedAt'] = '2026-11-30T00:01:00+01:00'
        remote['1']['candidates'] = list(reversed(ROWS))
        self.assertEqual(publish.merge_rounds(self.base, self.pending, remote), remote)

    def test_cannot_overwrite_previous_capture_or_changed_roster(self):
        base = copy.deepcopy(self.pending)
        changed = copy.deepcopy(base)
        changed['0']['opening']['capturedAt'] = 'different'
        with self.assertRaises(ValueError):
            publish.merge_rounds(base, changed, base)
        remote = copy.deepcopy(self.base)
        remote['0']['candidates'] = list(reversed(ROWS))
        with self.assertRaises(ValueError):
            publish.merge_rounds(self.base, self.pending, remote)

    def test_missing_or_stale_pages_are_not_a_success(self):
        slot = poll.capture_slot(NOW)
        with self.assertRaises(ValueError):
            publication.verify(self.pending, self.base, slot)
        stale = copy.deepcopy(self.pending)
        stale['0']['opening']['capturedAt'] = 'old'
        with self.assertRaises(ValueError):
            publication.verify(self.pending, stale, slot)
        publication.verify(self.pending, self.pending, slot)
        stale = copy.deepcopy(self.pending)
        del stale['1']
        with self.assertRaises(ValueError):
            publication.verify(self.pending, stale, slot)


if __name__ == '__main__':
    unittest.main()

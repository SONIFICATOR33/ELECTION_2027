import datetime as dt
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('weekly_poll', Path(__file__).resolve().parents[1] / 'scripts/weekly-poll.py')
poll = importlib.util.module_from_spec(spec)
spec.loader.exec_module(poll)


def instant(value):
    return dt.datetime.fromisoformat(value)


def rows():
    return [{'id': f'person-{i}', 'name': f'Person {i}', 'value': 20-i, 'asOf':'29 novembre 2026'} for i in range(11)]


class WeeklyPollTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.file = Path(self.temp.name) / 'weekly-polls.json'
        self.initial = {'0': {'friday':'2026-11-27', 'source':poll.SITE, 'candidates':rows()}}
        self.file.write_text(json.dumps(self.initial))

    def run_at(self, when, values=None):
        return poll.run(instant(when), self.file, lambda roster: rows() if values is None else values)

    def test_first_sunday_keeps_roster_and_seeds_next_round(self):
        self.assertIsNone(poll.capture_slot(instant('2026-11-29T23:58:59+01:00')))
        self.assertTrue(self.run_at('2026-11-29T23:59:00+01:00'))
        data = json.loads(self.file.read_text())
        self.assertEqual(data['0']['candidates'], self.initial['0']['candidates'])
        self.assertEqual(data['0']['opening']['scheduledAt'], '2026-11-29T23:59:00+01:00')
        self.assertEqual(data['1']['candidates'], rows())
        original = self.file.read_bytes()
        self.assertFalse(self.run_at('2026-11-30T12:00:00+01:00'))
        self.assertEqual(self.file.read_bytes(), original)

    def test_friday_same_round_and_no_early_collection(self):
        self.run_at('2026-11-29T23:59:00+01:00')
        self.assertFalse(self.run_at('2026-12-04T19:59:59+01:00'))
        self.assertTrue(self.run_at('2026-12-04T20:00:00+01:00'))
        data = json.loads(self.file.read_text())
        self.assertEqual(data['0']['closing']['scheduledAt'], '2026-12-04T20:00:00+01:00')
        self.assertNotIn('closing', data['1'])
        self.assertEqual(data['0']['opening']['scheduledAt'], '2026-11-29T23:59:00+01:00')

    def test_retry_across_midnight_and_missed_snapshot(self):
        self.assertTrue(self.run_at('2026-11-30T00:05:00+01:00'))
        self.assertEqual(json.loads(self.file.read_text())['0']['opening']['scheduledAt'], '2026-11-29T23:59:00+01:00')
        self.file.write_text(json.dumps(self.initial))
        before = self.file.read_bytes()
        with self.assertRaisesRegex(RuntimeError, 'Relevé manqué'):
            self.run_at('2026-11-30T08:00:00+01:00')
        self.assertEqual(self.file.read_bytes(), before)

    def test_incomplete_or_invalid_data_does_not_write(self):
        before = self.file.read_bytes()
        for values in (rows()[1:], rows() + [rows()[0]], [{**r, 'value':float('nan')} for r in rows()]):
            with self.assertRaises(ValueError):
                self.run_at('2026-11-29T23:59:00+01:00', values)
            self.assertEqual(self.file.read_bytes(), before)

    def test_paris_clock_change_and_last_round(self):
        for sunday, friday in [('2027-03-21','2027-03-26'),('2027-03-28','2027-04-02'),('2027-04-11','2027-04-16')]:
            offset = '+01:00' if sunday == '2027-03-21' else '+02:00'
            start = poll.capture_slot(instant(sunday+'T23:59:00'+offset))
            end = poll.capture_slot(instant(friday+'T20:00:00'+offset))
            self.assertEqual(start[0], end[0])
            self.assertEqual(start[2].hour,23); self.assertEqual(end[2].hour,20)
        self.assertIsNone(poll.capture_slot(instant('2027-04-18T23:59:00+02:00')))

    def test_candidate_leaving_homepage_is_still_fetched(self):
        roster = rows()[:10]
        links = ''.join(f'<a class="candidate-link" href="candidats/person-{i}.html">Person {i}</a>' for i in range(1,12))
        def page(path):
            return links if not path else '<p class="candidate-lede">Au 4 décembre 2026, ce candidat est en moyenne 10,5 %</p>'
        with patch.object(poll,'read',side_effect=page) as read:
            result = poll.fetch_rows(roster)
        self.assertIn('person-0', [r['id'] for r in result])
        read.assert_any_call('candidats/person-0.html')


if __name__ == '__main__':
    unittest.main()

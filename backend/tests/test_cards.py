"""Which graphics cards the server has, whether UnTube can use them, and which one converts the films."""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import cards
import conversions
import filmstream
import people
from tests import kit

backend = kit.backend
VIDEO = 'Cannot load libnvidia-encode.so.1\nThe minimum required Nvidia driver for nvenc is 530.41.03 or newer'


class Server(unittest.TestCase):
    """A made-up server: what Linux says of its cards, and what the container was given."""

    def setUp(self):
        top = Path(tempfile.mkdtemp(prefix='untube-cards-')); self.pci, self.dev, self.proc = top / 'pci', top / 'dev', top / 'proc'
        for folder in (self.pci, self.dev, self.proc):
            folder.mkdir()
        self.works, self.said, self.tried = set(), {}, []
        for name, value in (('PCI', self.pci), ('DEV', self.dev), ('NVIDIA', self.proc), ('_try', self._try)):
            p = mock.patch.object(cards, name, value); p.start(); self.addCleanup(p.stop)
        self.addCleanup(cards.choose, 'auto'); self.addCleanup(cards.forget); cards.choose('auto'); cards.forget()

    def _try(self, card):
        self.tried.append(card['maker'])
        return card['maker'] in self.works, self.said.get(card['maker'], '')

    def card(self, at, vendor, driver='', node='', *, kind='0x030000', given=False, model=''):
        d = self.pci / at; d.mkdir(); (d / 'class').write_text(kind + '\n'); (d / 'vendor').write_text(vendor + '\n')
        if driver:
            (d / 'driver').symlink_to(f'../../../bus/pci/drivers/{driver}')
        if node:
            (d / 'drm' / node).mkdir(parents=True); (d / 'drm' / 'card0').mkdir()
        if given and node:
            (self.dev / 'dri').mkdir(exist_ok=True); (self.dev / 'dri' / node).touch()
        if given and driver == 'nvidia':
            (self.dev / 'nvidiactl').touch(); (self.proc / at).mkdir(); (self.proc / at / 'information').write_text(f'Model: \t\t {model}\nIRQ:   \t\t 150\n')

    def intel(self, **more):
        self.card('0000:00:02.0', '0x8086', 'i915', 'renderD128', **{'given': True, **more})

    def nvidia(self, at='0000:01:00.0', **more):
        self.card(at, '0x10de', 'nvidia', 'renderD129', **{'given': True, 'model': 'NVIDIA GeForce RTX 3060', **more})

    def states(self):
        return [(c['maker'], c['state']) for c in cards.look()]


class LookTests(Server):
    def test_no_card(self):
        self.card('0000:00:1f.3', '0x8086', 'snd_hda_intel', kind='0x040300')
        self.assertEqual((cards.look(), cards.using()), ([], None))

    def test_one_that_works(self):
        self.intel(); self.works = {'intel'}
        self.assertEqual(cards.look(), [{'at': '0000:00:02.0', 'maker': 'intel', 'name': 'Intel', 'state': 'works'}])
        self.assertEqual((cards.using()['name'], cards.using()['node']), ('Intel', str(self.dev / 'dri' / 'renderD128')))

    def test_nvidia_says_its_own_name(self):
        self.nvidia(); self.works = {'nvidia'}
        self.assertEqual(cards.look(), [{'at': '0000:01:00.0', 'maker': 'nvidia', 'name': 'NVIDIA GeForce RTX 3060', 'state': 'works'}]); self.assertEqual(cards.using()['name'], 'NVIDIA')

    def test_amd_is_called_what_its_driver_says(self):
        self.card('0000:03:00.0', '0x1002', 'amdgpu', 'renderD128', given=True); self.works = {'amd'}
        self.said['amd'] = '[AVHWDeviceContext @ 0x1] VAAPI driver: Mesa Gallium driver 25.0.7-2 for AMD Radeon RX 6600 (radeonsi, navi23, LLVM 19.1.7, DRM 3.57, 6.12).'
        self.assertEqual([c['name'] for c in cards.look()], ['AMD Radeon RX 6600'])

    def test_there_but_not_given(self):
        self.intel(given=False); self.nvidia(given=False)
        self.assertEqual((self.states(), self.tried, cards.using()), ([('intel', 'away'), ('nvidia', 'away')], [], None))

    def test_only_one_of_two_from_nvidia_is_given(self):
        self.nvidia(); self.nvidia('0000:02:00.0', given=False); self.works = {'nvidia'}
        self.assertEqual(self.states(), [('nvidia', 'works'), ('nvidia', 'away')])

    def test_the_server_has_no_driver_for_it(self):
        self.card('0000:00:02.0', '0x8086'); self.card('0000:01:00.0', '0x10de', 'nouveau', 'renderD128', given=True); self.card('0000:03:00.0', '0x1002')
        self.assertEqual((self.states(), self.tried), ([('intel', 'asleep'), ('nvidia', 'asleep'), ('amd', 'asleep')], []))

    def test_kept_for_a_virtual_machine(self):
        self.card('0000:01:00.0', '0x10de', 'vfio-pci'); self.assertEqual(self.states(), [('nvidia', 'machine')])

    def test_given_but_closed(self):
        self.intel()
        with mock.patch.object(cards.os, 'access', lambda *a: False):
            self.assertEqual((self.states(), self.tried), ([('intel', 'closed')], []))

    def test_why_nvidia_does_not_work(self):
        self.nvidia()
        for said, state in ((VIDEO, 'video'), ('Cannot load libcuda.so.1', 'video'), ('Driver does not support the required nvenc API version. Required: 12.1 Found: 11.1\nThe minimum required Nvidia driver for nvenc is 530.41.03 or newer', 'old'), ('No capable devices found', 'fails')):
            with self.subTest(said):
                cards.forget(); self.said['nvidia'] = said; self.assertEqual(self.states(), [('nvidia', state)])

    def test_one_that_can_not(self):
        self.intel(); self.assertEqual(self.states(), [('intel', 'fails')])

    def test_a_card_only_for_a_screen(self):
        self.card('0000:05:00.0', '0x1a03', 'ast'); self.card('0000:06:00.0', '0x1234')
        self.assertEqual([(c['name'], c['maker'], c['state']) for c in cards.look()], [('ASPEED', '', 'unknown'), ('', '', 'unknown')]); self.assertEqual(self.tried, [])

    def test_one_that_linux_lists_nowhere(self):
        """Not every machine has its graphics on a bus of this kind."""
        (self.dev / 'dri').mkdir(); (self.dev / 'dri' / 'renderD128').touch(); self.works = {''}
        self.assertEqual((cards.look(), cards.using()['name']), ([{'at': 'renderD128', 'maker': '', 'name': '', 'state': 'works'}], ''))

    def test_a_card_is_tried_once(self):
        self.intel(); self.works = {'intel'}
        cards.look(); cards.using(); cards.look(); self.assertEqual(self.tried, ['intel']); cards.forget(); cards.using(); self.assertEqual(self.tried, ['intel'] * 2)

    def test_nothing_to_read_is_no_card(self):
        with mock.patch.object(cards, 'PCI', self.pci / 'nowhere'):
            self.assertEqual((cards.look(), cards.using()), ([], None))


class ChoiceTests(Server):
    def test_the_best_one_or_the_chosen_one(self):
        self.intel(); self.nvidia(); self.works = {'intel', 'nvidia'}
        for chosen, used in (('auto', 'nvidia'), ('intel', 'intel'), ('nvidia', 'nvidia'), ('amd', 'nvidia')):
            with self.subTest(chosen):
                cards.choose(chosen); self.assertEqual(cards.using()['maker'], used)
        cards.choose('processor'); self.assertIsNone(cards.using())

    def test_goes_on_with_another_one(self):
        self.intel(); self.nvidia(); self.works = {'intel'}; cards.choose('nvidia'); self.assertEqual(cards.using()['maker'], 'intel')

    def test_only_what_is_needed_is_tried(self):
        self.intel(); self.nvidia(); self.works = {'intel', 'nvidia'}; cards.choose('intel'); cards.using(); self.assertEqual(self.tried, ['intel'])


class SettingTests(Server):
    def setUp(self):
        super().setUp(); self.conn = kit.empty_library(self); self.who = kit.family(self.conn)
        self.robin, self.noor = kit.client('Robin', proved=True), kit.client('Noor'); self.addCleanup(filmstream.works.clear); filmstream._looked = -1000

    def ask(self, client=None):
        return (client or self.robin).get('/api/admin/cards')

    def test_what_an_admin_sees(self):
        self.intel(); self.nvidia(given=False); self.works = {'intel'}
        self.assertEqual(self.ask().get_json(), {'chosen': 'auto', 'now': {'maker': 'intel', 'name': 'Intel'}, 'cards': cards.look()})
        self.assertEqual(self.ask(self.noor).status_code, 403)

    def test_choosing(self):
        self.intel(); self.works = {'intel'}; filmstream.works['f1'] = conversions.works['v1'] = 'chip'
        with mock.patch.object(filmstream, 'stop_all') as stopped:
            self.assertEqual(self.robin.put('/api/admin/settings', json={'convert_with': 'processor'}).status_code, 200)
        stopped.assert_called_once(); self.assertEqual((filmstream.works, conversions.works, cards.using(), self.ask().get_json()['chosen'], self.ask().get_json()['now']), ({}, {}, None, 'processor', None))
        self.assertEqual(people.server_settings(self.conn)['convert_with'], 'processor')
        self.robin.put('/api/admin/settings', json={'convert_with': 'something'}); self.assertEqual(people.server_settings(self.conn)['convert_with'], 'processor')

    def test_no_card_is_tried_while_something_converts(self):
        self.intel(); self.works = {'intel'}; self.ask(); before = len(self.tried); filmstream._looked = -1000
        with mock.patch.object(conversions, 'converts', lambda: True):
            self.ask(); self.assertEqual(len(self.tried), before)
        self.ask(); self.assertGreater(len(self.tried), before)

    def test_choosing_the_same_stops_nobody(self):
        with mock.patch.object(filmstream, 'stop_all') as stopped:
            self.robin.put('/api/admin/settings', json={'convert_with': 'auto'})
        stopped.assert_not_called()

    def test_a_start_knows_what_was_chosen(self):
        people.save_server(self.conn, {'convert_with': 'processor'}); self.intel(); self.works = {'intel'}
        filmstream.begin_with(backend.server()['convert_with']); self.assertIsNone(cards.using())

    def test_opening_the_page_looks_again(self):
        """Who repaired the driver does not want to start UnTube again to see it."""
        self.intel(); clock = [1000.0]
        with mock.patch.object(filmstream, '_clock', lambda: clock[0]):
            self.assertEqual(self.ask().get_json()['now'], None); self.works = {'intel'}; filmstream.works['f1'] = 'processor'
            clock[0] += 5; self.assertEqual((self.ask().get_json()['now'], filmstream.works), (None, {'f1': 'processor'}))
            with mock.patch.object(filmstream, 'converts', lambda: True):  # a card does not make endlessly many at once
                clock[0] += 60; self.assertEqual(self.ask().get_json()['now'], None)
            clock[0] += 60; self.assertEqual((self.ask().get_json()['now'], filmstream.works), ({'maker': 'intel', 'name': 'Intel'}, {}))


if __name__ == '__main__':
    unittest.main()

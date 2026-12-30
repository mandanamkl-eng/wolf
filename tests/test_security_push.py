"""Offline behavior tests: no real push-service, broker, registry or market calls."""
import importlib.util
import io
import json
import os
import pathlib
import runpy
import sys
import types
import unittest
import urllib.request
from unittest.mock import patch

ENGINE = pathlib.Path(__file__).resolve().parents[1] / 'trade' / 'engine'
S = importlib.util.spec_from_file_location('pushlib', ENGINE / 'pushlib.py')
P = importlib.util.module_from_spec(S)
S.loader.exec_module(P)
class PushGateTest(unittest.TestCase):
    def setUp(self):
        self.subs = [
            dict(id='fixture-allowed', dev='allow', sub={'endpoint':'fixture-allow'}, own=[{}]),
            dict(id='fixture-revoked', dev='revoke', sub={'endpoint':'fixture-revoke'}, own=[{}]),
            dict(id='fixture-legacy', sub={'endpoint':'fixture-legacy'}, own=[{}])]
        self.sent = []
        self.fake = types.ModuleType('pywebpush')
        self.fake.webpush=lambda **kw: self.sent.append(kw)
        self.fake.WebPushException=Exception
        self.env={'PUSH_URL':'https://fixture.invalid','PUSH_KEY':'fake','VAPID_PRIV':'fake','PUSH_ALLOW_LEGACY':'1'}
        self.msgs=[dict(kind='buy', title='fixture', body='fixture')]
    def fake_req(self, rq, **kw):
        if rq.full_url.endswith('/subs'):
            return io.BytesIO(json.dumps(dict(subs=self.subs)).encode())
        raise AssertionError('unexpected external call: '+rq.full_url)
    def test_shared_push_unknown_authorization_fails_closed(self):
        with patch.dict(os.environ,self.env,clear=True),patch.dict(sys.modules,{'pywebpush':self.fake}),patch.object(urllib.request,'urlopen',self.fake_req),patch.object(P,'gate_ids',return_value=None),patch.object(P,'ntfy_all'):
            P.webpush_all(self.msgs)
        self.assertEqual(self.sent,[])
    def test_sell_with_unknown_authorization_sends_neutral_line_only(self):
        msgs=[dict(kind='sell', title='SECRET', body='SECRET', sym='SECRET', pid='SECRET')]
        with patch.dict(os.environ,self.env,clear=True),patch.dict(sys.modules,{'pywebpush':self.fake}),patch.object(urllib.request,'urlopen',self.fake_req),patch.object(P,'gate_ids',return_value=None),patch.object(P,'ntfy_all'):
            P.webpush_all(msgs)
        self.assertEqual([x['subscription_info']['endpoint'] for x in self.sent],['fixture-allow','fixture-revoke'])
        self.assertNotIn('SECRET',''.join(x['data'] for x in self.sent))
    def test_shared_push_only_currently_approved(self):
        with patch.dict(os.environ,self.env,clear=True),patch.dict(sys.modules,{'pywebpush':self.fake}),patch.object(urllib.request,'urlopen',self.fake_req),patch.object(P,'gate_ids',return_value={'allow'}),patch.object(P,'ntfy_all'):
            P.webpush_all(self.msgs)
        self.assertEqual([x['subscription_info']['endpoint'] for x in self.sent],['fixture-allow'])
    def test_personal_push_unknown_authorization_stops_before_market_call(self):
        with patch.dict(os.environ,self.env,clear=True),patch.dict(sys.modules,{'pushlib':P,'pywebpush':self.fake}),patch.object(sys,'argv',['owncheck.py','unused']),patch.object(urllib.request,'urlopen',self.fake_req),patch.object(P,'gate_ids',return_value=None):
            with self.assertRaises(SystemExit) as e:
                runpy.run_path(str(ENGINE/'owncheck.py'),run_name='__main__')
        self.assertEqual(e.exception.code,0)
        self.assertEqual(self.sent,[])
if __name__=='__main__': unittest.main()

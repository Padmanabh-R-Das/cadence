"""The sealed copy of the plan, as cadence_ai.py reads and writes it. The database is a pretend one."""
import base64
import contextlib
import io
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import cadence_ai as ai  # noqa: E402

# made with Node's WebCrypto; app/tests/bridge.test.ts reads the same file
V = json.loads((Path(__file__).parent / "seal_vectors.json").read_text(encoding="utf-8"))
KEY, ID = V["key"], V["id"]
h = bytes.fromhex


class Gcm(unittest.TestCase):
    """Test cases 13 to 16 of the GCM specification that NIST published (AES-256)."""

    K = h("feffe9928665731c6d6a8f9467308308" * 2)
    IV = h("cafebabefacedbaddecaf888")
    P = h("d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72"
          "1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255")
    C = h("522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa"
          "8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662898015ad")

    def check(self, key, iv, plain, aad, sealed, tag):
        self.assertEqual(ai.gcm_seal(key, iv, plain, aad).hex(), (sealed + h(tag)).hex())
        self.assertEqual(ai.gcm_open(key, iv, sealed + h(tag), aad), plain)

    def test_published_vectors(self):
        zero, iv = bytes(32), bytes(12)
        self.check(zero, iv, b"", b"", b"", "530f8afbc74536b9a963b4f1c4cb738b")
        self.check(zero, iv, bytes(16), b"", h("cea7403d4d606b6e074ec5d3baf39d18"), "d0d1c8a799996bf0265b98b5d48ab919")
        self.check(self.K, self.IV, self.P, b"", self.C, "b094dac5d93471bdec1a502270e3cc6c")
        aad = h("feedfacedeadbeeffeedfacedeadbeefabaddad2")
        self.check(self.K, self.IV, self.P[:60], aad, self.C[:60], "76fc6ece0f4e1768cddf8853bb2d551b")

    def test_a_changed_box_does_not_open(self):
        box = ai.gcm_seal(bytes(32), bytes(12), b"plan", b"id")
        for bad, aad in ((box[:-1] + bytes([box[-1] ^ 1]), b"id"), (bytes([box[0] ^ 1]) + box[1:], b"id"), (box, b"other")):
            with self.assertRaises(ValueError):
                ai.gcm_open(bytes(32), bytes(12), bad, aad)


class SameAsTheBrowser(unittest.TestCase):
    def test_names_and_boxes(self):
        name, key = ai.derive(KEY)
        self.assertEqual((name, key.hex(), len(name)), (ID, V["seal_hex"], 43))
        for b in V["boxes"]:
            self.assertEqual(ai.open_text(KEY, b["c"], b["n"]), b["text"])
            box = ai.gcm_seal(key, base64.b64decode(b["n"]), b["text"].encode(), ID.encode())
            self.assertEqual(base64.b64encode(box).decode(), b["c"])

    def test_every_box_gets_its_own_nonce(self):
        a, b = ai.seal_text(KEY, "same"), ai.seal_text(KEY, "same")
        self.assertNotEqual(a["n"], b["n"])
        self.assertEqual(ai.open_text(KEY, b["c"], b["n"]), "same")


def field(v):
    return {"booleanValue": v} if isinstance(v, bool) else {"integerValue": str(v)} if isinstance(v, int) else {"stringValue": v}


class Database:
    """Just enough of Firestore's REST: get one document, and make one that is not there."""

    def __init__(self):
        self.docs, self.seen = {}, []

    def put(self, path, **f):
        self.docs[path] = {k: field(v) for k, v in f.items()}

    def __call__(self, method, url, body=None):
        self.seen.append(url + json.dumps(body))
        if method == "GET":
            path = url.split("/documents/")[1]
            return (200, {"fields": self.docs[path]}) if path in self.docs else (404, {})
        w = body["writes"][0]
        path = w["update"]["name"].split("/documents/")[1]
        if path in self.docs:
            return 409, {}
        self.docs[path] = w["update"]["fields"]
        return 200, {}

    def inbox(self, box):
        return {p.rsplit("/", 1)[1]: d for p, d in self.docs.items() if p.startswith(f"bridge/{box}/inbox/")}


class ReadAndWrite(unittest.TestCase):
    SNAP = {"today": "2027-01-02", "tasks": [{"id": "k1", "title": "Graphs", "minutes": 30}]}

    def setUp(self):
        self.db = Database()
        self.old, ai.http = ai.http, self.db

    def tearDown(self):
        ai.http = self.old

    def sealed(self, write=True, **more):
        self.db.put(f"bridge/{ID}", v=2, write=write, **ai.seal_text(KEY, json.dumps({**self.SNAP, **more})))

    def read(self, **kw):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            got = ai.fetch(KEY, **kw)
        return got, err.getvalue()

    def opened(self, d):
        return json.loads(ai.open_text(KEY, d["c"]["stringValue"], d["n"]["stringValue"]))

    def test_reads_the_sealed_copy_without_ever_sending_the_key(self):
        self.sealed()
        got, said = self.read()
        self.assertEqual((got["snap"], got["sealed"], got["write"], said), (self.SNAP, True, True, ""))
        ai.send(KEY, [{"do": "message", "text": "secret words"}])
        self.assertNotIn(KEY, "".join(self.db.seen))
        self.assertNotIn("secret words", "".join(self.db.seen))
        (message,) = self.db.inbox(ID).values()
        self.assertEqual(sorted(message), ["c", "n"])
        self.assertEqual(self.opened(message), [{"do": "message", "text": "secret words"}])

    def test_says_sealed_once_while_the_old_copy_exists(self):
        self.sealed(write=False, old_copy=True)
        self.read()
        self.read()
        box = self.db.inbox(ID)
        self.assertEqual(list(box), ["sealed"])
        self.assertEqual(self.opened(box["sealed"]), [{"do": "sealed"}])
        self.assertLessEqual(len(box["sealed"]["c"]["stringValue"]), 80)  # the rules take no more there

    def test_says_nothing_without_an_old_copy_or_on_a_dry_run(self):
        self.sealed()
        self.read()
        self.sealed(old_copy=True)
        self.read(signal=False)
        self.assertEqual(self.db.inbox(ID), {})

    def test_works_whether_or_not_the_old_copy_is_still_there(self):
        self.sealed()
        self.db.put(f"bridge/{KEY}", write=True, snap="{}")
        self.assertEqual(self.read()[0]["snap"], self.SNAP)
        del self.db.docs[f"bridge/{KEY}"]
        self.assertEqual(self.read()[0]["snap"], self.SNAP)
        self.assertEqual(ai.send(KEY, [{"do": "message", "text": "hi"}]), *self.db.inbox(ID))

    def test_falls_back_to_the_old_copy_with_one_line(self):
        self.db.put(f"bridge/{KEY}", write=True, snap=json.dumps(self.SNAP))
        got, said = self.read()
        self.assertEqual((got["snap"], got["sealed"]), (self.SNAP, False))
        self.assertEqual(said, "Cadence hasn't sealed this copy yet; open Cadence once\n")
        ai.send(KEY, [{"do": "message", "text": "hi"}], got["sealed"])
        (message,) = self.db.inbox(KEY).values()
        self.assertEqual(json.loads(message["ops"]["stringValue"]), [{"do": "message", "text": "hi"}])

    def test_the_write_command_uses_whichever_copy_there_is(self):
        self.sealed()
        out = io.StringIO()
        old_key, ai.load_key = ai.load_key, lambda given=None: KEY
        old_in, sys.stdin = sys.stdin, io.StringIO('[{"do":"done_task","id":"k1"}]')
        try:
            with contextlib.redirect_stdout(out):
                self.assertEqual(ai.main(["write", "-"]), 0)
        finally:
            ai.load_key, sys.stdin = old_key, old_in
        (message,) = self.db.inbox(ID).values()
        self.assertEqual(self.opened(message)[0]["do"], "done_task")

    def test_a_revoked_key_and_a_plan_that_does_not_open(self):
        with self.assertRaisesRegex(ai.Trouble, "no longer known"):
            self.read()
        self.db.put(f"bridge/{ID}", v=2, write=True, c="AAAA" * 8, n="A" * 16)
        with self.assertRaisesRegex(ai.Trouble, "could not be read"):
            self.read()


if __name__ == "__main__":
    unittest.main()

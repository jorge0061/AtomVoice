import importlib.util
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest
spec=importlib.util.spec_from_file_location('release',Path(__file__).with_name('release.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
class ReleaseTest(unittest.TestCase):
    def test_sign_and_refuse_mismatches(self):
        with tempfile.TemporaryDirectory() as td:
            d=Path(td)
            p=d/'key.pem';q=d/'pub.pem';other=d/'other.pem'
            r.openssl('ecparam','-name','prime256v1','-genkey','-noout','-out',p)
            r.openssl('pkey','-in',p,'-pubout','-out',q)
            r.openssl('ecparam','-name','prime256v1','-genkey','-noout','-out',other)
            image=b'\xe9'+b'\x00'*40000+b'VER|C124|OTA1008\0'
            digest=r.sha(image)
            r.check_image(image,digest,1008)
            package=r.pack(image,1008,p.read_text(),q)
            self.assertEqual(r.verify(package,digest,1008,q),image)
            with self.assertRaises(ValueError):r.pack(image,1008,other.read_text(),q)
            with self.assertRaises(ValueError):r.check_image(image,digest,1009)
            with self.assertRaises(ValueError):r.verify(package,'0'*64,1008,q)
            with self.assertRaises(ValueError):r.verify(package[:-1]+b'X',digest,1008,q)
            with self.assertRaises(subprocess.CalledProcessError):
                changed=bytearray(package);changed[60]^=1
                r.verify(changed,digest,1008,q)
    def test_existing_public_release(self):
        releases=r.PUBLIC.parent
        import json
        for entry in json.loads((releases/'releases.json').read_text())['releases']:
            pkg=(releases/entry['file']).read_bytes()
            self.assertEqual(r.sha(pkg),entry['sha256'])
            n=int.from_bytes(pkg[52:54],'little');img=pkg[54+n:]
            self.assertEqual(r.verify(pkg,r.sha(img),entry['build'],r.PUBLIC),img)
if __name__=='__main__':unittest.main()

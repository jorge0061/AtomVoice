#!/usr/bin/env python3
"""Create a signed, app-only AtomC124 OTA package. Run privately, never upload the private key."""
import argparse, hashlib, subprocess, struct, tempfile
from pathlib import Path

def main():
    a=argparse.ArgumentParser()
    a.add_argument('--app', type=Path, required=True)
    a.add_argument('--build', type=int, required=True)
    a.add_argument('--key', type=Path, required=True)
    a.add_argument('--out', type=Path, required=True)
    args=a.parse_args()
    image=args.app.read_bytes()
    if not 32768 <= len(image) <= 0x1e0000 or not 1 <= args.build <= 0xffffffff:
        raise SystemExit('image/build out of range')
    if image[0] != 0xe9:
        raise SystemExit('not an ESP application image')
    marker=f'VER|C124|OTA{args.build}'.encode()+b'\0'
    if marker not in image:
        raise SystemExit('application image build marker does not match signed build')
    manifest=struct.pack('<8sIII32s',b'ATOMC124',1,args.build,len(image),hashlib.sha256(image).digest())
    with tempfile.TemporaryDirectory() as d:
        p=Path(d)/'manifest'
        p.write_bytes(manifest)
        sig=subprocess.check_output(['openssl','dgst','-sha256','-sign',str(args.key),str(p)])
    if not 8<=len(sig)<=80:
        raise SystemExit('unexpected signature size: use ECDSA P-256 PEM')
    args.out.write_bytes(manifest+struct.pack('<H',len(sig))+sig+image)
    print(f'signed app build {args.build}, {len(image)} bytes, {len(sig)} byte DER signature')
if __name__=='__main__': main()

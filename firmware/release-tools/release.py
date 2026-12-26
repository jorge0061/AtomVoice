#!/usr/bin/env python3
"""Trusted release utility. Executed only from locked firmware-signing branch."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import tempfile

TARGET = b'ATOMC124'
REPO = 'jorge0061/AtomVoice'
MAX_IMAGE = 0x1e0000
PUBLIC = Path(__file__).resolve().parents[1] / 'distribution/public-key.pem'
NAME = 'unsigned-atomtext-app'
def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(b):
    return hashlib.sha256(b).hexdigest()

def identifier(value, digits):
    require(bool(re.fullmatch(f'[0-9a-f]{{{digits}}}', value)), 'Invalid digest or commit')
    return value

def read_inputs():
    source = identifier(os.environ['SOURCE_SHA'], 40)
    digest = identifier(os.environ['IMAGE_SHA256'], 64)
    run = os.environ['BUILD_RUN']
    require(bool(re.fullmatch(r'[1-9][0-9]{0,19}',run)), 'Invalid workflow run ID')
    build = os.environ['BUILD_NUMBER']
    require(bool(re.fullmatch(r'[1-9][0-9]{3,9}',build)), 'Invalid build number')
    build = int(build)
    require(1004 <= build <= 0xffffffff,'Invalid build number')
    notes = os.environ['RELEASE_NOTES'].strip()
    require(0 < len(notes) <= 600 and not any(ord(c)<32 for c in notes),'Notes must be a single line, 1-600 characters')
    return source,digest,run,build,notes

def check_image(image, digest, build):
    require(32768 <= len(image) <= MAX_IMAGE and image[0] == 0xe9,'Invalid ESP32 application image')
    require(sha(image)==digest,'Image SHA-256 mismatch')
    require(f'VER|C124|OTA{build}'.encode()+b'\0' in image,'Image build marker mismatch')

def openssl(*args, input=None):
    return subprocess.run(['openssl',*map(str,args)],input=input,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout

def pack(image, build, key, pub):
    header=struct.pack('<8sIII32s',TARGET,1,build,len(image),hashlib.sha256(image).digest())
    with tempfile.TemporaryDirectory() as tmp:
        d=Path(tmp); secret=d/'private.pem'; manifest=d/'manifest'
        secret.write_text(key,encoding='utf-8')
        secret.chmod(0o600)
        try:
            require(openssl('pkey','-in',secret,'-pubout','-outform','DER') == openssl('pkey','-pubin','-in',pub,'-pubout','-outform','DER'),'Private key does not match installed OTA trust root')
            manifest.write_bytes(header)
            signature=openssl('dgst','-sha256','-sign',secret,manifest)
        finally:
            secret.unlink(missing_ok=True)
    require(8<=len(signature)<=80,'Invalid ECDSA signature size')
    return header+struct.pack('<H',len(signature))+signature+image

def verify(package, digest, build, pub):
    require(54 <= len(package) <= MAX_IMAGE+134,'Invalid OTA package size')
    target,fmt,version,size,expected=struct.unpack('<8sIII32s',package[:52])
    length=struct.unpack('<H',package[52:54])[0]
    require(target==TARGET and fmt==1 and version==build and 8<=length<=80,'Invalid OTA header')
    signature=package[54:54+length];image=package[54+length:]
    require(size==len(image) and expected==hashlib.sha256(image).digest(),'Invalid OTA image hash or size')
    check_image(image,digest,build)
    with tempfile.TemporaryDirectory() as tmp:
        d=Path(tmp);sig=d/'sig';manifest=d/'manifest'
        sig.write_bytes(signature);manifest.write_bytes(package[:52])
        openssl('dgst','-sha256','-verify',pub,'-signature',sig,manifest)
    return image

def preflight(out):
    source,digest,run,build,notes=read_inputs()
    r=json.loads(subprocess.check_output(['gh','api',f'repos/{REPO}/actions/runs/{run}']))
    require(r['head_sha']==source and r['head_branch']=='main' and r['head_repository']['full_name']==REPO
        and r['status']=='completed' and r['conclusion']=='success' and r['event'] in ['push','workflow_dispatch']
        and r['path'].split('@')[0]=='.github/workflows/firmware-build.yml','Not a successful trusted main build')
    a=json.loads(subprocess.check_output(['gh','api',f'repos/{REPO}/actions/runs/{run}/artifacts?name={NAME}']))
    require(a['total_count']==1 and len(a['artifacts'])==1,'Expected exactly one build artifact')
    art=a['artifacts'][0]
    require(art['name']==NAME and not art['expired'] and 0<art['size_in_bytes']<=MAX_IMAGE+65536,'Invalid artifact')
    out.mkdir(parents=True,exist_ok=False)
    subprocess.run(['gh','run','download',run,'--repo',REPO,'--name',NAME,'--dir',str(out)],check=True)
    files=list(out.iterdir()); imagefile=out/'AtomText.ino.bin'
    require(files==[imagefile] and imagefile.is_file() and not imagefile.is_symlink(),'Unexpected artifact files')
    check_image(imagefile.read_bytes(),digest,build)
    # User reviews source and exact digest, not just an untrusted build label.
    safe_notes = notes.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    safe_notes = re.sub(r"([\\`*{}\[\]()#+.!_|~-])", r"\\\1", safe_notes)
    summary=f'## Firmware signing request\n\n- Release: OTA {build}\n- Build commit: `{source}`\n- [Review build workflow](https://github.com/{REPO}/actions/runs/{run})\n- [Review source](https://github.com/{REPO}/commit/{source})\n- Unsigned binary SHA-256: `{digest}`\n- Publish after signing: {os.environ["PUBLISH"]}\n- Notes: {safe_notes}\n\nReview the code and build before authorizing production signing.\n'
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf-8') as f:f.write(summary)

def filename(build):
    return f'AtomText-OTA{build}-C124.atomota'

def sign(source_path,out):
    source,digest,run,build,notes=read_inputs()
    image=source_path.read_bytes();check_image(image,digest,build)
    secret=os.environ.pop('OTA_SIGNING_KEY_PEM','')
    require(bool(secret.strip()),'Signing environment secret OTA_SIGNING_KEY_PEM is missing')
    package=pack(image,build,secret,PUBLIC)
    verify(package,digest,build,PUBLIC)
    out.mkdir(parents=True,exist_ok=False)
    (out/filename(build)).write_bytes(package)
    print(f'Verified signed OTA {build}, SHA-256 {sha(package)}')

def publish(package_dir, checkout):
    source,digest,run,build,notes=read_inputs()
    package_file=package_dir/filename(build)
    require(list(package_dir.iterdir())==[package_file] and package_file.is_file() and not package_file.is_symlink(),'Unexpected signed artifact')
    package=package_file.read_bytes();verify(package,digest,build,PUBLIC)
    # Do not run source-controlled code while credentials are present. Compare
    # firmware inputs from the approved build with HEAD, including public key.
    def git(*args):
        return subprocess.check_output(['git','-C',str(checkout),*args],stderr=subprocess.STDOUT)
    git('merge-base','--is-ancestor',source,'HEAD')
    git('diff','--exit-code',source,'HEAD','--','firmware/AtomText','firmware/tests','firmware/prepare_public_key.py','firmware/distribution/public-key.pem','.github/workflows/firmware-build.yml')
    dest=checkout/'firmware/distribution'
    require(dest.is_dir() and not dest.is_symlink() and not (dest/'releases.json').is_symlink(),'Invalid distribution directory')
    require(openssl('pkey','-pubin','-in',dest/'public-key.pem','-pubout','-outform','DER')==openssl('pkey','-pubin','-in',PUBLIC,'-pubout','-outform','DER'),'Public key mismatch')
    manifest_path=dest/'releases.json'
    manifest=json.loads(manifest_path.read_bytes())
    releases=manifest['releases']
    require(manifest['schema']==1 and manifest['target']=='ATOMC124' and len(releases)<16,'Invalid or full release manifest (archive old releases manually)')
    versions=[x['build'] for x in releases]
    require(len(set(versions))==len(versions) and build>max(versions,default=0),'Build is not newer than published version')
    new=dest/filename(build)
    require(not new.exists() and not new.is_symlink(),'Package already exists')
    new.write_bytes(package)
    releases.append({'build':build,'file':new.name,'bytes':len(package),'sha256':sha(package),'notes':notes})
    manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    # Stage and commit exact reviewed package and manifest; non-force push.
    git('add','--',str(new.relative_to(checkout)),str(manifest_path.relative_to(checkout)))
    git('-c','user.name=Atom Voice release bot','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit','-m',f'Publish verified Atom Voice OTA {build}')
    git('push','origin','HEAD:refs/heads/main')
    print(f'Published OTA {build}: {sha(package)}')

def main():
    a=argparse.ArgumentParser()
    sub=a.add_subparsers(dest='mode',required=True)
    p=sub.add_parser('preflight');p.add_argument('--out',type=Path,required=True)
    p=sub.add_parser('sign');p.add_argument('--image',type=Path,required=True);p.add_argument('--out',type=Path,required=True)
    p=sub.add_parser('publish');p.add_argument('--package-dir',type=Path,required=True);p.add_argument('--checkout',type=Path,required=True)
    args=a.parse_args()
    try:
        if args.mode=='preflight':preflight(args.out)
        elif args.mode=='sign':sign(args.image,args.out)
        else:publish(args.package_dir,args.checkout)
    except (ValueError,KeyError,subprocess.SubprocessError,OSError,struct.error) as e:
        # Never print subprocess stderr, key content, env, or arbitrary API bodies.
        if isinstance(e,ValueError): print('Release rejected:',str(e)[:200])
        else: print('Release rejected: validation or command failed')
        raise SystemExit(1)
if __name__=='__main__':main()

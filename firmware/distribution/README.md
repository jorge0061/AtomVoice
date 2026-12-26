# Console firmware releases

Only public, credential-free, signed AtomC124 application packages belong here.
The console build validates the manifest, full package hash, image hash, target,
version marker and ECDSA signature with public-key.pem before publication.

`releases.json` starts empty: no package is claimed available until an actual
compiled and signed file is listed. Add the file and its manifest entry together
after checking hardware compatibility. Do not publish any personalized trial
firmware or private signing key. Sign locally or through the isolated, owner-approved signing workflow described in ../../docs/FIRMWARE-SIGNING.md. Never use a repository-wide secret or normal build job.

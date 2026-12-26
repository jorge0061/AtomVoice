# Atom Voice maintainer instructions

- Do not access, print, request, rotate, or commit the OTA private signing key. The existing public key is the hardware trust root.
- Normal code changes, firmware compilation and tests do not need the signing secret.
- Firmware releases use the owner-approved GitHub workflow described in [docs/FIRMWARE-SIGNING.md](docs/FIRMWARE-SIGNING.md). Normal development must never update the locked `firmware-signing` branch, change environment protections, approve signing on the owner's behalf, or bypass a signature check. Ask the owner if release is required and not explicitly requested.
- Dispatch `Review and sign firmware` only using the dedicated branch and reviewed successful main build inputs. Publish only when explicitly requested; otherwise produce a signed testing artifact.
- No real patient data or credentials in commits, logs, artifacts, tests or public deployment.

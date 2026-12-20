# AtomText firmware — C124 (prototype source only)

For M5Stack ATOM S3 Lite, 4 MB ESP32-S3. This directory is the sanitized source from the OTA 1001/1002 hardware trial plus the OTA 1003 multi-device candidate. It is not a general-distribution firmware release; no executable firmware or real provisioning PIN or key is included.

- Arduino ESP32 core 3.2.0; esp32:esp32:esp32s3; USBMode=default, CDCOnBoot=default, PartitionScheme=min_spiffs (same as trial). Preserve the OTA partition layout and NVS for any trial migration; do not write a monolithic full image over a paired device.
- Before compiling, provision a per-device private pairing code in `AtomText/PairingPin.h`; the example intentionally fails closed. A reusable public firmware must first implement a safe provisioning process (not one shared static PIN).
- Insert the public verification key for the chosen release trust chain in `AtomText/OtaPublicKey.h` locally. A production verification key can be published only after that policy is finalized. The corresponding private signing key must NEVER be put in GitHub, Cloudflare, firmware, the console, logs, or this ZIP.
- Increment `ATOM_OTA_BUILD` for each new signed image. Sign the app-only ESP image privately, not a full merged image:
  `python3 sign_ota.py --app <app-only.bin> --build <new-number> --key <private-file-outside-repo> --out <release.atomota>`
- The existing development devices trust the existing trial public key, and changing that key requires an explicitly planned migration. Do not replace the current user's key or PIN as part of this source-only preparation.
- Release signed updates as GitHub Release assets, with build, target, SHA-256 and compatibility notes. The current web UI accepts a locally downloaded .atomota file; automatic release discovery/download is a later feature.
- Verify normal text input, Windows IME OFF, Mac Unicode, BLE reconnect, unauthorized pairing rejection, OTA signature/hash/version rejection, cancellation, interruption, rollback, and device-specific provisioning on actual hardware. A new distribution build and provisioning mechanism are still pending.

OTA 1003 multi-device trial behavior:
- Full eFuse MAC-derived ID is stable across updates; the advertising name is AV plus the last six hex digits of the conventional MAC representation. The primary advertisement still fits 31 bytes. The short name is not an authentication credential.
- At power-up, fresh pairing is closed. An idle, disconnected physical button press of at least 3 seconds opens pairing for at most 60 seconds, indicated by an orange blink. A successful new pairing closes it. Existing trusted bonds reconnect without this action; fresh PIN negotiation outside the window is refused even for previously bonded peers.
- Existing MITM/Secure Connections GATT protection is retained. Verify peer address/identity (including iOS resolvable private addresses), pairing timing, existing-bond reconnect, and unauthorized requests on real hardware. The new identity attribute and authenticated CFG|DEVICE query accommodate cached GATT layouts after OTA.
- Source and compile/host checks are not equivalent to actual two-phone/two-Atom testing; do not use the trial as a public general-distribution firmware. A per-device PIN provisioning workflow remains required.

Host test commands (no device/credentials):
```sh
g++ -std=c++17 tests/protocol_test.cpp -o /tmp/atom-protocol-test && /tmp/atom-protocol-test
g++ -std=c++17 tests/ota_protocol_test.cpp -o /tmp/atom-ota-test && /tmp/atom-ota-test
g++ -std=c++17 tests/pairing_gate_test.cpp -o /tmp/atom-pair-test && /tmp/atom-pair-test
```


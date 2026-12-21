# AtomText firmware — C124

Target: M5Stack ATOM S3 Lite, 4 MB ESP32-S3. OTA 1004 adds configurable Windows IME OFF diagnostics and PIN-less LE Secure Connections Just Works pairing. OTA 1005 adds test-only explicit IME ON (LANG1) and two ON-then-toggle candidates. The source is a release candidate until compiled, signed and verified on hardware.

## Build / release

- Arduino ESP32 core 3.2.0; esp32:esp32:esp32s3; USBMode=default, CDCOnBoot=default, PartitionScheme=min_spiffs (same as the existing OTA devices). Preserve the OTA partition layout and NVS.
- Run `python3 firmware/prepare_public_key.py` from the repository root before compiling. It generates the locally ignored `AtomText/OtaPublicKey.h` from the public verification key. The signing key stays private, outside GitHub, Cloudflare, the firmware, logs and the console.
- The public verification key is the existing OTA trust root so already provisioned devices can accept a signed update. The production signing process signs the app-only image, never a full merged image.
- Increment `ATOM_OTA_BUILD` for each signed image. Sign locally: `python3 firmware/sign_ota.py --app <app-only.bin> --build <new-number> --key <private-file-outside-repo> --out firmware/distribution/AtomText-OTA<new-number>-C124.atomota`.
- Add an entry to `firmware/distribution/releases.json` with build, exact filename, byte count, full package SHA-256 and notes. Only a verified package listed in the manifest is copied by the console build. No PIN, patient data, old personal trial binary or signing secret may be published. The console checks the file and transfers it only after user confirmation; the Atom verifies the signature, hash, target and monotonic build number.
- The console opens the same settings page after OTA, attempts reconnect to the same registered device and requires a physical confirmation for each update. Test Windows/Mac input and reconnection before confirming the build. Rollback remains available while pending.

## Pairing

- At power-up, fresh pairing is closed. An idle, disconnected physical button press of at least 3 seconds opens the window for at most 60 seconds (orange blink). A successful bond ends the window. Existing trusted bonds reconnect without this action. No fixed PIN is compiled into this firmware.
- LE Secure Connections Just Works uses encrypted links and bonded keys; it does **not** authenticate the peer against an active MITM during initial pairing. Pair only in a trusted environment, with the intended device nearby. This tradeoff is intentional for screenless hardware. Refuse new key exchange outside the physical pairing window; do not erase existing bonds on update or failed connection.
- Full eFuse MAC-derived ID is stable; the short advertising name is AV + last six hex digits. It is not an authentication credential. The console checks the complete identity before writes.
- New pairing, existing MITM bond migration, iOS private-address resolution, fresh key exchange rejection, multiple devices, OTA rollback and USB HID must be verified on physical hardware before routine clinical use.

## Windows IME OFF

- Default L = dedicated LANG2. Settings allow testing N = Muhenkan, J = Kana then JIS toggle, U = Kana then US Alt+grave, and manual OFF. Test each from both IME ON and OFF in Notepad; persist only a verified method. The USB acknowledgement means key reports were sent, not that Windows IME changed. Mac mode never sends these Windows keys. OTA 1005 adds O = explicit ON (test only, cannot be saved), P = explicit ON then JIS half/full, Q = explicit ON then US Alt+grave. First test O from A and あ; only use P/Q if both initial states end in A and actual text input succeeds.
- Core host tests exercise command parsing and key sequences; the PC itself is the authority on which method works.

## Host tests

```sh
g++ -std=c++17 firmware/tests/protocol_test.cpp -o /tmp/atom-protocol-test && /tmp/atom-protocol-test
g++ -std=c++17 firmware/tests/ota_protocol_test.cpp -o /tmp/atom-ota-test && /tmp/atom-ota-test
g++ -std=c++17 firmware/tests/pairing_gate_test.cpp -o /tmp/atom-pair-test && /tmp/atom-pair-test
```

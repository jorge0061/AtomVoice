# AtomText firmware — C124

Target: M5Stack ATOM S3 Lite, 4 MB ESP32-S3. OTA 1004 adds configurable Windows IME OFF diagnostics and PIN-less LE Secure Connections Just Works pairing. OTA 1005 added test-only IME ON and ON-then-toggle candidates. OTA 1006 removes all IME configuration and restores fixed IME OFF. OTA 1007 derives the idle LED from the authenticated Bluetooth link and pairing window, without waiting for a text transfer. OTA 1008 accepts a transfer of line breaks alone (the console's line-break button); spaces alone are still rejected. OTA 1009 routes all printable characters, including ASCII, through the configured Windows decimal/hexadecimal or Mac Unicode Hex Input encoding at all four speeds; normalized newlines still send the raw Enter key, and tabs still normalize to spaces. The source is a release candidate until compiled, signed and verified on hardware.

## Build / release

- Arduino ESP32 core 3.2.0; esp32:esp32:esp32s3; USBMode=default, CDCOnBoot=default, PartitionScheme=min_spiffs (same as the existing OTA devices). Preserve the OTA partition layout and NVS.
- Run `python3 firmware/prepare_public_key.py` from the repository root before compiling. It generates the locally ignored `AtomText/OtaPublicKey.h` from the public verification key. The signing key stays private: outside GitHub repository files, Cloudflare, firmware, logs and the console. The approved GitHub Environment Secret is the only permitted CI location.
- The public verification key is the existing OTA trust root so already provisioned devices can accept a signed update. The production signing process signs the app-only image, never a full merged image. For owner-approved GitHub signing see [release instructions](../docs/FIRMWARE-SIGNING.md); local signing remains a fallback.
- Increment `ATOM_OTA_BUILD` for each signed image. Sign locally: `python3 firmware/sign_ota.py --app <app-only.bin> --build <new-number> --key <private-file-outside-repo> --out firmware/distribution/AtomText-OTA<new-number>-C124.atomota`.
- Add an entry to `firmware/distribution/releases.json` with build, exact filename, byte count, full package SHA-256 and notes. Only a verified package listed in the manifest is copied by the console build. No PIN, patient data, old personal trial binary or signing secret may be published. The console checks the file and transfers it only after user confirmation; the Atom verifies the signature, hash, target and monotonic build number.
- The console opens the same settings page after OTA, attempts reconnect to the same registered device and requires a physical confirmation for each update. Test Windows/Mac input and reconnection before confirming the build. Rollback remains available while pending.

## Pairing

- At power-up, fresh pairing is closed. An idle, disconnected physical button press of at least 3 seconds opens the window for at most 60 seconds (orange blink). A successful bond ends the window. Existing trusted bonds reconnect without this action. No fixed PIN is compiled into this firmware.
- LE Secure Connections Just Works uses encrypted links and bonded keys; it does **not** authenticate the peer against an active MITM during initial pairing. Pair only in a trusted environment, with the intended device nearby. This tradeoff is intentional for screenless hardware. Refuse new key exchange outside the physical pairing window; do not erase existing bonds on update or failed connection.
- Full eFuse MAC-derived ID is stable; the short advertising name is AV + last six hex digits. It is not an authentication credential. The console checks the complete identity before writes.
- New pairing, existing MITM bond migration, iOS private-address resolution, fresh key exchange rejection, multiple devices, OTA rollback and USB HID must be verified on physical hardware before routine clinical use.

## LED states (OTA 1007)

- Disconnected or not yet authenticated: off.
- Physical new-pairing window: amber blink; successful authentication immediately restores the connected mode color regardless of blink phase. Expiry without connection turns it off.
- Authenticated and idle: blue (Windows decimal), magenta (Windows hexadecimal), teal (Mac Unicode).
- Receiving/queued/typing: existing amber/cyan/green indicators; OTA retains its amber update indicator. Temporary button feedback is unchanged.
- The main loop computes the desired LED on every iteration and writes only changed RGB values. It does not require a first text transfer to repaint.

## Windows IME OFF

- OTA 1006 sends only the dedicated LANG2 IME OFF report (0x91), once before each accepted Windows decimal/hex transfer, regardless of speed. No setting, diagnostic, or toggle remains. The former NVS IME choice is ignored and removed; the Windows/Mac encoding mode and Bluetooth bonds are preserved.
- Mac Unicode mode sends no Windows IME key. A USB acknowledgement means the key report was sent, not that Windows or an editor applied it. The owner reported that LANG2 worked in Notepad with Microsoft IME but not in the electronic medical record editor; ATOK and explicit ON were ineffective. When necessary, manually turn IME OFF in the target editor before sending. Test with non-patient text.
- Retired CFG|IME messages from an older cached console are consumed without triggering HID, changing settings, or interrupting a pending transfer. Host tests cover the exact OFF sequence, failure release, invalid modes, and Mac exclusion.

## Host tests

```sh
g++ -std=c++17 firmware/tests/protocol_test.cpp -o /tmp/atom-protocol-test && /tmp/atom-protocol-test
g++ -std=c++17 firmware/tests/ota_protocol_test.cpp -o /tmp/atom-ota-test && /tmp/atom-ota-test
g++ -std=c++17 firmware/tests/pairing_gate_test.cpp -o /tmp/atom-pair-test && /tmp/atom-pair-test
g++ -std=c++17 firmware/tests/led_state_test.cpp -o /tmp/atom-led-test && /tmp/atom-led-test
```

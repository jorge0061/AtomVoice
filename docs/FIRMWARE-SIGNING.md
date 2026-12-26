# Firmware release: GitHub-only, owner-approved signing

The public repository and console contain only the public verification key and signed applications. Never request the signing PEM in a chat, commit, pull request, build artifact, log, browser console, or Cloudflare Worker. Keep the original offline backup. The existing ECDSA P-256 trust root remains unchanged.

## For any AI or maintainer

1. Work on main (or a review branch that will merge to main). Increment ATOM_OTA_BUILD in firmware/AtomText/OtaVersion.h only for an actual firmware change. Do not touch the trust root, OTA partition layout, or signing workflow as a side effect of normal application changes.
2. Run host tests and console regression tests. Push the firmware source to main. The **Build unsigned AtomText** workflow (or its manual dispatch on main) produces the app-only `unsigned-atomtext-app` artifact. Confirm successful conclusion, exact main commit and SHA-256 of AtomText.ino.bin from the compile log. No private key is available to this workflow.
3. In [Actions](https://github.com/jorge0061/AtomVoice/actions), open **Review and sign firmware**. Dispatch on the locked `firmware-signing` branch, NOT main. Provide build_run (run ID), source_sha (40 hex), image_sha256 (64 hex), build_number, single-line release_notes. Select publish only when explicitly authorized to distribute the build. Without publish, the result is a signed OTA artifact for testing, not an announced update.
4. Read the preflight job summary. Only the repository owner should review the source, exact binary hash, build results and publication flag, and approve the `firmware-production-signing` environment. Do not automatically approve on the owner's behalf or unlock the branch.
5. The protected job signs only the byte-for-byte image verified by preflight, confirms the secret's public key equals the installed trust root, and verifies the resulting signature. The signing job has read-only repository permission and the signing secret is present only in one step.
6. If publish is true, a separate job without the secret re-verifies the artifact, confirms the source commit is an ancestor of current main and that firmware inputs haven't changed, enforces a strictly newer build and pushes the package plus manifest in a normal fast-forward commit. No code from current main is executed by that job. Confirm Cloudflare deployed the latest manifest; if its Git integration did not rebuild, trigger the existing console deployment through Cloudflare, not another signing operation. Do not auto-retry a failed sign/publish.
7. Verify on physical hardware (Bluetooth reconnect, USB HID, rollback and changed feature). A signed artifact and passed host tests alone do not establish hardware compatibility.

## One-time owner setup (before adding the real secret)

- Create a dedicated branch named `firmware-signing` from the audited release-tool commit. Apply a branch protection rule with **Lock branch** and **Do not allow bypassing** enabled; no force pushes/deletions. Ordinary AI changes stay on main. If changes to the trusted signing code are needed, remove the environment secret, explicitly review the new branch contents, re-lock the branch, re-test, then register the secret again.
- Create environment `firmware-production-signing`. Set deployment branches/tags to **Selected branches and tags**, with exactly one branch: `firmware-signing` (not a tag). Require review by the account owner, turn off administrator bypass. In a single-maintainer repository, prevent-self-review cannot be enabled if the same identity dispatches and approves. The owner must personally approve; an AI with owner/admin credentials is not an independent security boundary. Never let ordinary AI agents change repo admin/security settings or approve this environment.
- Confirm restrictions BEFORE entering the PEM as the environment secret `OTA_SIGNING_KEY_PEM`. Do not put it under repository-wide Secrets. The secret is decryptable inside an approved job; GitHub Secrets is not a non-exportable KMS. This workflow uses hosted runners, with immutable pinned actions, no third-party build execution during signing, and a separate publication job. Keep the real key out of test runs. Do not reuse secrets in public-repo PR jobs.

## Local fallback

The locally run `firmware/sign_ota.py` remains available for the original owner with the existing key. Never change the embedded public key merely to make a build signable. If cloud signing or verification fails, stop and investigate rather than disabling signature checks.

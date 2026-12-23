# 非公開配布準備・テスト結果

検証日：2026年12月20日

| 対象 | 状態 |
|---|---|
| 静的ビルド（共通コンソール・初回設定ガイド・音声診断） | 合格 |
| 静的ホスティングと個別API Workerの構成分離 | 合格 |
| GitHub URLが指定された際の設定ガイド用Cloudflareデプロイリンク生成 | 合格（例示URLで検証、現在はリンク未設定） |
| 接続コード・署名付きセッション・有効期限・接続元の照合・コード変更による失効・Worker間の分離 | 合格（模擬環境） |
| CORS、接続コードの誤入力、長期APIキーをブラウザから送信しないこと、リクエストサイズとレート制限の処理 | 合格（模擬環境） |
| AI未接続状態、URLのみ永続化、ブラウザセッション保存、解除と期限切れ | 合格（模擬環境） |
| 音声入力、校閲と紹介状生成、医学単位、要確認時の手動送信、無音停止、再送・BLE接続・OTA UI | 既存回帰テスト合格（模擬環境） |
| ファームウェアのUSB/HID/BLEとOTAプロトコルのホスト用C++テスト | 合格 |
| 実ブラウザの描画確認 | 未実施（この環境に動作するChromiumバイナリを確認できず） |
| Cloudflareの実デプロイ、課金、モデル利用権限、通信速度、Bluefy、実機OTA、Windows IME OFF | 未実施 |
| 公開用ファームウェアの個別ペアリング・本番署名鍵・自動OTAリリース検出 | 未実装 |

実APIへのリクエストやCloudflareへのデプロイを行っていない。既存の個人用ChatGPT Sitesや実機ファームウェアに変更を加えていない。このテスト実行時点ではGitHubへの公開も行っていない。

テスト実行ログ（JavaScript、模擬データのみ）：

```text

> test
> node scripts/auth-test.mjs && node scripts/regression.mjs && node scripts/client-test.mjs

Personal API: exact origin, CORS, authentication, expiry, cross-Worker isolation, code rotation, rate limits, body bounds, mock upstream, no key leak passed.
Auth, server API contract, client JS and BLE protocol checks passed.
Incremental append, prefix preservation, context, stale result, edits, composition, blank and stop checks passed.
Numeric notation equivalence, true value changes, candidate retention and review state checks passed.
AT2 multi-frame, completion-only history/clear, error preservation and history resend checks passed.
CRLF/CR/LF preservation, consecutive linebreaks, tabs to spaces and whitespace-only rejection passed.
Device metrics parsing, actual mode, and stale/mismatched report rejection passed.
Fastest default, one-time migration, immediate manual send and history resend checks passed.
Text send uses explicit manual proofreading only; edits restore raw output without scheduling API calls.
Long documents: exact chunks, unique IDs, sequential acknowledgement, full completion, cancellation, partial failure and aggregate timing passed.
Long document proof requests preserve boundaries within the per-call limit.
Mobile layout structure, viewport adaptation and history resend location passed.
iPhone keyboard focus layout: initial focus, 212px viewport, raw/corrected switch and keyboard dismissal passed.
Windows decimal/hex and Mac Unicode capability, confirmed switching, failed acknowledgement blocks send, legacy fallback passed.
Speech diagnostic: independent static page, API detection, cumulative result-index deduplication, continuous recognition, permission errors, content-free report passed.
Realtime: out-of-order finals and commits, duplicate events, repeated speech, independent drafts, serialized HID, failure/stop/disconnect, no automatic retry and sentence segmentation passed.
Whole-page startup, workflow switch, interim -> unique finalized bubble, and unsent handoff to summary passed.
Hold-to-talk file endpoint: authenticated, configured origin, format/size checks and current transcription model passed.
Hold-to-talk UI: no API during hold, release once, warm mic reuse, repeated clips, silence, cancellation, permission race, optional proof safety and mode switch passed.
Plugin-derived medical proofreading, ordered final-only reviews, immediate ordered delivery, duplicate suppression, stop flush and ambiguity/cancel safeguards passed.
Common real-time proofreading toggle persists across recording modes.
Parallel hold pipeline: same-gesture warm start, overlapping upload/proof/HID, out-of-order completion, exactly-once ordered delivery, controls and background cancellation passed.
Clean main UI and one-tap history resend without API, auto-send activation or overlapping duplicate sends passed.
Bottom hold-to-talk placement, larger thumb target, continuous and summary layout restoration passed.
Default live auto-send, disconnection safeguard, explicit OFF persistence and nominal-ending punctuation passed.
Chat bubbles, conditional typing indicator, small accessible mode toggles, swipe-to-lock, tap-to-finish, normal release and cancel safety passed.
Saved legacy preferences cannot trigger automatic text proofreading; manual tap, raw editing and independent voice options passed.
Referral: explicit manual transfer allows warnings and preserves markers; automatic output remains guarded, stale results rejected.
Text proofreading: unacknowledged numeric warnings remain visible and manual transmission works.
Swipe-lock realtime: local prefix ordering, visible deltas, automatic sends while held, return to ordinary holds, and stop during negotiation checked.
Locked realtime manual mode and background cancellation safety passed.
Settings: globally available current recording selection, persistence, UI toggle synchronization, clear hardware availability and labels, no hidden stale input-mode settings.
Idle shutdown: 10/20 second elapsed thresholds, voice reset, commit independence, final retention, no silent upload or reconnect, negotiation cancellation, saved and invalid defaults passed.
Continuous startup cancellation closes microphone and prevents late API connection.
Medical units: exact spoken example, rate/denominator normalization, idempotence, no inferred units, unchanged warning markers, unit mismatch safety and server fallback passed.
OTA signed package format, build monotonicity, length, offset and status checks passed.
Client: disconnected startup, HTTPS Worker restriction, rejection of API-key paste, token-only scoped requests, session restore/expiry, disconnect and no persistence of code passed.
```


## OTA 1003・複数端末登録（追加試験）
- Node模擬BLE：2台同時運用向けの登録一覧、前回端末先頭、接続名表示、同じ短い名前でも異なる完全IDを拒否、登録済みブラウザIDの照合、選択キャンセル、getDevices非対応時の選択、旧版およびiOSのGATTキャッシュを模擬したCFG|DEVICE取得。既存の音声・校閲・OTA UI回帰テストも合格。
- C++ホスト：電源投入時の受付閉鎖、3秒長押しによる時間窓ポリシー、60秒で失効、既存ボンド・新規PIN認証の区別、期限外拒否、millis桁あふれ、固有BLE名のバイト順、短い名前の衝突時も完全IDが異なること。
- ESP32-S3 Arduino 3.2.0向けの試験ビルド成功（プログラム約1.04 MB、OTAパーティション1.97 MBの52%）。試験鍵で署名したOTAファイルのサイズ・イメージハッシュ・ECDSA署名を検証済み。実機未検証：元のボンドでOTA更新・再接続、iOSプライベートアドレスの解決、新規ペアリング受付制限とPIN入力、2台同名/近接時の拒否、USB HIDのWindows/Mac入力、ロールバック。公開リポジトリには試験用PIN・署名秘密鍵・OTAバイナリを含めない。

## OTA 1004 / Console distribution
- Node automated API, BLE mocks, IME candidate command acknowledgement, user confirmation, stale/new manifest validation, hash rejection, connection-time update prompt and all existing regressions: passed.
- C++ host tests: IME command parsing and candidate report sequences, Mac exclusion, OTA protocol, physical pairing window: passed.
- Arduino ESP32 core 3.2.0 CI: unsigned app-only image compiled successfully (1,037,056 bytes); artifact SHA-256 checked against the build receipt before local ECDSA signing. Public console build verified the package signature, image hash, version marker and manifest hash. The signing private key was not uploaded to the repository or CI.
- Real-device USB HID, Windows IME change, PIN-less LE Secure Connections pairing (including migration of existing authenticated bonds), Bluefy OTA, rollback and reconnection: not yet verified. The first release requires the owner to run these checks using non-patient test text before confirming the update.

## OTA 1005 / ATOK IME ON diagnostics
- Owner reported LANG2 IME OFF works with Microsoft IME, but ATOK did not react; other tested candidates could toggle rather than force OFF.
- Added test-only LANG1 IME ON (O), LANG1 ON then JIS half/full (P), and LANG1 ON then US Alt+grave (Q). The ON-only command cannot be saved or run as transmission preparation. P/Q require tests from both initial states and explicit user confirmation. Existing L/N/J/U/manual settings, Mac exclusion and older firmware compatibility remain unchanged.
- Node regression suite and C++ host tests (including new HID sequences, failure short-circuit, ON-only persistence rejection and older-firmware gating) passed. ESP32-S3 Arduino 3.2.0 CI compiled successfully (1,037,152 bytes). Verified artifact digest and build marker, signed the application image with the existing trust root, and verified the signature and release manifest during static console build.
- Physical ATOK results remain unverified; test with Notepad and fictional text, first ON alone from A and あ, then verify P/Q from both initial states and test actual Unicode input before storing a method.

## Console settings UX (OTA 1005 remains unchanged)
- Reorganized the existing in-page settings into recording, PC input and AI processing; setup, firmware maintenance and diagnostics are collapsed by default with compact status summaries. All settings and API credentials retain the existing persistence mechanism; navigation never reloads the page.
- Updating/confirmation requires no scrolling on automatic open: the existing OTA controls are promoted to the first group, with a fixed app-bar action to return to them. The panel stays pinned through completion, and an existing pending firmware also prompts for confirmation on connection without a newer manifest. Updating still requires an explicit button and the existing physical confirmation/signature checks.
- Node regression tests passed: UI controls and persistence, connected/saved status, collapsed setup, newer-release priority, pending confirmations, completion feedback, busy/duplicate guards, Bluetooth mock and all earlier API/IME/speech tests. Static build validated both existing signed OTA packages. No change to firmware binaries or personal API server logic.

## OTA 1006 / Fixed Windows IME OFF
- Owner observations: Microsoft IME OFF worked in Notepad but not in the electronic medical record editor; the dedicated ON key did not work in the editor or with ATOK. No claim of resolving editor-side behavior.
- Dedicated LANG2 (0x91) is sent before Windows decimal/hex transfers at all speeds. No IME selector or test commands in the console; obsolete stored NVS preference no longer affects behavior and is removed. Mac Unicode mode, encoding preferences and Bluetooth bonds are unchanged.
- Node regression suite and C++ host protocol tests passed, including retired command rejection, hold/release timing, Mac exclusion, legacy connection and update priority. Arduino ESP32 core 3.2.0 CI compiled an app-only image (1035888 bytes). Artifact digest and version verified; signed with existing OTA trust root.
- Actual OTA install, USB input, reconnection and editor behavior on hardware remain to be verified by the owner using non-patient text. If IME OFF is not applied, manually set the target editor to direct input before sending.

## Voice review v2 / Context-aware realtime proofreading
- Dedicated clinical dictation prompt distinguishes plausible phonetic misrecognitions from real measurements and retains uncertainty markers for important clinical ambiguity. Realtime transcription prompt adds general cardiology vocabulary, never patient data. Manual proofreading and referral prompts remain unchanged.
- Same-recording bounded preceding and already-final following context, no context across independent recordings, no additional requests for the lookahead. Unconfirmed proposals stay visible with the original, and numeric/unit changes, uncertainty markers or changes in a bounded set of critical terms disarm automatic sending. Confirmed manual transmission remains possible; moving into text preserves numeric warnings. Cancellation/error paths retain raw text.
- Node API and simulated speech tests passed: bounded context sent to the API, ordered final-only delivery, no cross-recording leakage, numeric-looking lexical error, candidate plus raw retention, warning on critical term/negation changes, manual cancel and editable handoff, no unexpected retry, existing authentication/speech/OTA regressions. No real OpenAI usage or clinical audio tested; accuracy improvement must be checked with fictional dictation.

### Bluetooth 接続の短縮（2026-12-23）

- 模擬BLE：1台登録時の中間画面省略、初回の登録導線、複数台の明示的選択、iOS／Bluefyの新規ページでの未検証キャッシュ回避、同一ページ内の確認済みキャッシュ再利用、キャッシュ失敗・キャンセル時の直接再試行、個体ID不一致時の打鍵禁止、設定からの端末管理を確認。
- 実機Bluefyの選択画面・GATT再接続の所要時間とタップ数は未確認。ファームウェアの変更・再ペアリングは不要。


### Bluetooth接続手順の一本化（2026-12-23）

- Node模擬BLE：初回・履歴なし・履歴1台・複数台で同じブラウザ機器選択を使用し、独自の登録／許可一覧を挟まない。選択キャンセルで既存接続を維持し、同一端末を選ぶ場合は再接続不要。既知のブラウザIDに対する個体ID不一致と固有名不一致を拒否し、認証失敗時に書き込み不可、履歴消去後も同じ接続経路が利用可能、旧版とOTA後のキャッシュされたGATT属性を検証。
- 本体の暗号化・ボンド・60秒の新規ペアリング受付制限、OTA再接続は変更なし。OSのボンド情報はWebから列挙／削除せず、ブラウザ側の履歴は許可リストではない。
- 実機Bluefyでの表示・接続タップ数・初回のOSペアリング表示は未検証。


## OTA 1007 / Authenticated connection LED

The idle RGB color previously depended on changes in the queued-text or encoding state, allowing a dark half of the pairing blink to persist after authentication until the first transfer. The loop now derives the desired color from current authenticated connection, pairing, mode, transfer and OTA state every iteration and suppresses duplicate RGB writes. No BLE authentication, pairing gate, HID sequence, NVS key or update partition changes.

- Host LED tests passed: disconnected/unauthenticated idle is dark; authenticated reconnect lights each mode without a transfer; authentication during either half of the pairing blink restores mode color; window expiry turns it off; receiving, ready, typing and update colors remain distinct.
- Existing host protocol, pairing and OTA tests and console JS regression tests passed.
- Physical hardware verification is pending: test pairing from both blink phases, normal reconnect without sending text, disconnect/reconnect in all three modes, and a non-patient HID send before confirming the OTA.
- GitHub Actions ESP32 core 3.2.0 compile passed; signed OTA 1007 app package validated against the existing public key, build marker and release manifest by the console build.

## Jev diagnostic

Mock tests verify the existing strict gate, exact unchanged fast-pass, bounded explicit fixed-phrase diagnostic, numerical results, HTTP status and failure categories, no patient-provided text or key in diagnostic output, auth/origin/rate limits, no paid fallback on diagnostic, and ordinary Sol fallback. Live API validation is separate.

Cloudflare Workers compatibility date 2026-12-19 predates the 2026-12-22 default for redirect:error. Use redirect:manual and reject all 3xx responses without following them; mocked regression covers 302 and credential format validation. No compatibility date or provider endpoint changes.

### Numeric Jev routing and voice review transmission (2026-12-23)
- Regression coverage: Jev judges numeric utterances without changing accepted text; Luna and explicit uncertainty bypass are retained. High-confidence examination-name corrections avoid false numeric differences. When automatic transmission is enabled, review warnings remain visible; detected numeric or protected clinical changes send the recognition original instead of the proposal, and other review proposals may be sent with their marker. Failed recognition, failed proofreading and unknown delivery still halt automatic transmission. Manual mode retains warnings and the editable candidate. These tests simulate the device and API; they do not establish clinical accuracy.

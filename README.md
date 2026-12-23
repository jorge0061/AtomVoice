# Atom Voice（開発中・実機検証用）

スマートフォンからBluetooth経由でM5Stack ATOM S3 Liteへ文章を送信し、USBキーボードとしてPCへ入力するツールです。テキスト送信に加え、利用者自身のAPIで日本語音声認識、カルテ校閲、紹介状作成を利用できます。

**[Atom Voice を開く](https://atom-voice-console.mano-yutaro.workers.dev/)** ｜ [AI接続の初回設定ガイド](https://atom-voice-console.mano-yutaro.workers.dev/setup.html)

共通コンソールを試験公開中です。一般配布用ファームウェアと個人APIの実機検証は準備中。患者を特定できる情報による試験は行わないでください。

ライセンス：MIT（詳細は [LICENSE](LICENSE)）。

## 構成

- **GitHub**：ソースの唯一の管理場所。署名済みの公開用ファームウェアと配信情報も管理する。
- **公開者のCloudflare**：全員が開く共通コンソール。静的アセット専用のWorker（`console/wrangler.jsonc`）で配信。API、DB、認証用サーバー、利用者キー、音声ファイルを置かない。通常の閲覧ではWorkerスクリプトを実行しない。
- **各利用者のCloudflare**：個別のAI API Worker（ルートの `wrangler.jsonc`）。利用者自身のOpenAI APIキーをSecretに登録。校閲、紹介状、録音認識、Realtimeの短時間接続用資格情報発行に限定。Realtime音声は端末からOpenAIへのWebRTC通信。共通コンソールの配信元に文章・音声は送信しない設計。
- **利用者のスマホ**：BluefyなどWeb Bluetooth対応ブラウザでAtomへ送信。AI未接続でもテキスト入力・PC送信・設定から署名済みの配信版・ローカルOTAファイルによる更新が可能。

```
                    GitHub（ソース・Release）
                          │
                   Git連携／自動配信
                          ▼
             公開者のCloudflare（静的コンソール）
                          │ HTML/CSS/JSのみ
                          ▼
利用者のiPhone ── Bluetooth ── Atom S3 Lite ── USB HID ── PC
       │
       └── 利用者自身のCloudflare Worker ── OpenAI API
       └── OpenAI Realtime（短時間資格情報で直接通信）
```

静的コンソールの閲覧はCloudflareの現行仕様では無料・無制限。API Workerは各自のアカウントに所属する。料金・条件変更、無料枠、OpenAI料金は利用者が確認する。中央のAPI中継や共通APIキーは用意しない。

## 1. 公開者が準備するコンソール

1. このリポジトリ（https://github.com/jorge0061/AtomVoice）にソースコードを管理する。秘密ファイル・患者データ・個人試験用OTAは入れない。生成された静的アセットはビルド時に作成する。
2. Node.js 22以降で `npm test`、`npm run build`。出力は `console/public/` の静的ファイルのみ。
3. Cloudflare Workers & Pages → Create application → GitHubから同じリポジトリを接続。Worker名を `atom-voice-console` とし、プロジェクトのルートをリポジトリ最上位にする。
   - Build command: `npm test && ATOM_REPO_URL=https://github.com/jorge0061/AtomVoice npm run build`
   - Deploy command: `npx wrangler deploy --config console/wrangler.jsonc`
   - 無料プランのまま、Workerのスクリプト・関数・DB・課金用バインディングを追加しない。
   - 公開URL：`https://atom-voice-console.mano-yutaro.workers.dev`。本番 Worker URL を有効化済み。
4. 共有コンソールURLを決めたら、利用者用の許可Originとして案内する（末尾の / やパスは不要）。同一のOriginを継続使用すると、設定やWeb Bluetoothの権限が保ちやすい。旧ChatGPT SitesからOriginが変わる場合、ブラウザ側で最初にBluetoothアクセスを再許可する必要があり得る。
5. ビルドコマンドで `ATOM_REPO_URL` を指定し、初回設定ガイドに利用者向けのDeploy to Cloudflareリンクを生成する。
6. Git連携のproductionブランチは `main`。以後はソースの更新をpushすると、テスト通過後に共通コンソールを再配信できる（初回ビルド・公開確認済み）。

CLIによる公開は `npm install && npm run build && npx wrangler deploy --config console/wrangler.jsonc`（必要な場合のみ実行）。

## Bluetooth接続（複数台）

- 対応ファームウェアでは本体固有の名前（例：`AV6789AB`）を表示します。登録一覧では機種名（ATOM S3 Lite）も表示します。
- **登録済みが1台の場合**：画面右上のBluetoothボタンを押すと、登録一覧を挟まず前回のAtomへ再接続します。複数台登録済みの場合は、毎回登録一覧から接続先を選択します。前回の接続先は最上段です。接続先変更・登録の追加／削除・切断は「設定 → Bluetooth接続先」または接続中のBluetoothボタンから行えます。
- **初回登録**：本体が待機中かつ未接続の状態でボタンを3秒長押しして離し、オレンジ点滅中（最大60秒以内）に「新しいAtomを登録」から端末を選びます。OTA 1004以降はPIN不要。旧版ではPINが必要です。通常は新規ペアリングを許可しません。
- 登録済みの個体は認証済みGATTで48-bit個体IDを照合し、別のAtomへの打鍵を防ぎます。自動接続は行わず、明示的なタップで接続します。
- iOS／Bluefyではページ再読み込みなどで未検証の保存済みBluetoothオブジェクトが古くなることがあるため、新規ページでは直接ブラウザの機器選択を開きます。同じページで確認済みのオブジェクトは再利用します。他の対応ブラウザでは許可済み端末オブジェクトも利用でき、機器選択が不要な場合があります。Bluefyの実機では追加の機器選択タップ・再試行が生じる場合があります。
- コンソールの「削除」は登録リストを外す操作です。iPhoneなどOSのBluetoothペアリング解除とは別です。旧ファームウェアは個体IDと新規ペアリング受付制限に未対応です。

## 2. 利用者の初回設定（共通コンソールの設定ガイドから）

APIを使わない場合は不要。

1. OpenAI Platformで自分のプロジェクトとAPIキーを作り、APIの請求設定を確認する。ChatGPTのサブスクリプションとは別。
2. 自分のCloudflareアカウントを用意し、公開リポジトリの Deploy to Cloudflare ボタンから **API Worker** を作る。[Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fjorge0061%2FAtomVoice) を利用する。セットアップ時の入力欄またはデプロイ後のSettings → Variables and Secretsで以下を登録する。
   - `OPENAI_API_KEY`: Secret。自分のOpenAI APIキー。
   - `ATOM_ACCESS_CODE`: Secret。初回設定ガイドで生成したランダムな32文字のURL-safe接続コード。自分のパスワード管理等に保存する。OpenAI APIキーとは別物。
   - `ATOM_ALLOWED_ORIGIN`: 共通コンソールの正確なHTTPS Origin。`https://atom-voice-console.mano-yutaro.workers.dev` を入力する。
   - `LOGIN_RATE`、`API_RATE`、`TOKEN_RATE` はルートのWrangler構成に含む。実際の展開後に3つが動くことを確認する。
3. 共通コンソールを開いて、設定 → AI接続で自分の `https://…workers.dev` WorkerのURLと接続コードを入力。
4. 接続済みになったら架空の文章で校閲を試す。「接続済み」はサーバーの認証・設定有無の確認であり、OpenAIの残高や全モデルの権限までは確認しない。
5. 初回接続時に「接続コードをこの端末に保存」を選ぶと、URLにひも付けて接続コードをブラウザのローカルストレージに保存する。認証トークンは最長12時間で、期限切れ時は保存済みコードで必要時のみ再認証する。個人端末でのみ保存し、共用端末ではチェックを外す。接続解除で保存済みコードとセッショントークンを消去する。OpenAI APIキーは保存しない。

CLIで個別APIを展開する場合はルートの `npx wrangler deploy`、それぞれ `npx wrangler secret put OPENAI_API_KEY` 等で設定する（実行前にコード・通信先をレビューする）。本番リポジトリやブラウザにAPIキーを入れない。

## 3. 更新

- コンソール：公開者がGitHubへ更新をpushして再配信。
- 個人API：必要な場合だけ、利用者が自身のGitHubコピーを変更内容に同期してWorkerを再デプロイする。上流GitHubの更新は利用者のコピーに自動反映されない。互換性のない変更ではprotocol番号を変更し、更新を案内する。秘密設定は利用者側で管理し続ける。
- 校閲モデル：設定からGPT-5.4 mini、GPT-5.4、GPT-6.2 Sol（低思考）、Luna → 6.2 Sol、Jev → 6.2 Solを選択可能。高速判定は音声入力のAI校閲時だけ行う。選んだ判定モデル（OpenAI Decisions API gpt-6-luna または TypeSafe AI jev-1.16.0）に同じ質問で自然さと誤認識の疑いを評価させ、高い自然さ（0.98以上）かつ低い疑い（0.02以下）なら原文を保持。数値・明示的な要確認箇所、判定不能・APIエラーはSolに回す。手動校閲・紹介状はSolで生成する。判定の閾値は暫定で、医学的正しさを保証しない。モデル選択は端末保存し、既存の選択は変更しない。個人API Workerも同じ版へ更新する（公開URLの応答に Decisions and Jev auto routing enabled と表示）。Lunaには追加キー不要、Jevには別途TypeSafe AIのAPIキーが必要。
- Jevの設定：任意。https://console.typesafe.ai/ でAPIキーを発行し、Billingで利用枠を設定する。Zero Data Retentionを有効化し、個人API WorkerのVariables and Secretsに `TYPESAFE_API_KEY`（Secret）を登録して配信する。キーをブラウザやGitHubに入力しない。再読み込みして「Jev → 6.2 Sol」を選択すると、判定対象の文章と同一録音内の参考文だけをTypeSafe AIに送信する。数値などは直接Solへ、Jevの判定エラーはSolへ回す。音声本文はOpenAIで認識する。利用状況・診断に処理時間と判定時間を表示し、履歴には使用モデルを表示する。Jevの概算費用は標準単価で計算する。利用者自身でデータ保持・契約・医療機関の方針を確認し、架空の文章で比較する。
- リアルタイム校閲 v2：同じ録音の直前最大3発話（最大360字）と、既に確定した直後の発話（最大180字）を参考として送る。校閲案に数値・単位・重要語の変化や不明箇所があれば原文と並べて表示し自動送信を止める。手動で確認・編集・送信できる。新プロンプトと認識用語ヒントを利用するには個人API Workerも更新する（公開URLの応答に Voice review v2 と表示）。診療上の正確性を保証する機能ではない。
- 本体：接続時に配信版を確認し、より新しい版があれば設定の更新画面を表示する。利用者が更新ボタンを押したときだけBluetoothで転送する。配信情報と署名済み公開用ファイルは `firmware/distribution/` に置く。個人用ファイルの手動更新も残す。
- `firmware/` はC124試験版のサニタイズ済みソース。OTA 1004以降はPIN不要の暗号化ペアリングに対応。OTA 1006からWindows送信前のIME操作はOFF専用キーに固定（検証・切替設定は廃止）。電子カルテやATOKがOFFキーに反応しない場合は、PC側で手動でIMEをOFFにしてから送信する。初期ペアリング時のMITM耐性はないため、信頼できる環境で登録する。配信開始前にコンパイル・署名・実機検証が必要。

## 4. テストと次のステップ

```sh
npm test
npm run build
```

テストはNodeの模擬API・模擬ブラウザ・模擬BLE、静的ビルドを用いる。実費の発生するOpenAIリクエストは送っていない。共通コンソールはCloudflareへデプロイ済みで、公開ページと初回設定ガイドの表示を確認した。個人Workerのデプロイ、Bluefyでのマイク/BLE/リアルタイム通信/CSP、実API、無料枠、OTAとWindows IME OFFは架空データを用いて実機で確認する。

本番の医療運用の可否は別途、医療機関の情報セキュリティ・委託先と契約・データ保護等の審査が必要。患者を特定できる情報を入れず、AI結果とPCの入力結果を人が照合する。詳しくは SECURITY.md。

### 公式ドキュメント
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/ci-cd/builds/
- https://developers.cloudflare.com/workers/platform/deploy-buttons/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://platform.openai.com/docs



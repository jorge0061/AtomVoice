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

## Bluetooth接続

- **通常の接続**：Atomの電源を入れ、画面右上の「接続」を押して、Bluefyなどのブラウザが表示する機器一覧から利用するAtomを選びます。利用履歴が0台でも複数台でも、同じ操作で接続できます。接続後は右上に本体固有の名前（例：`AV6789AB`）が表示されます。
- **初めて使うスマホ・ペアリング解除後**：本体が待機中かつ未接続の状態でボタンを3秒長押しして離し、オレンジ点滅中（最大60秒以内）に同じ「接続」ボタンから選択します。OTA 1004以降はPIN不要。旧版はPINが必要です。新規ペアリングは信頼できる場所で行ってください。
- **接続先の変更**：右上の接続中の機種名を押して、ブラウザの機器一覧から選び直します。切断は「設定 → Bluetooth接続 → 接続を切る」で行います。切断や履歴の消去はOSのペアリング解除ではありません。
- Atom Voiceが独自に端末を登録する手順はありません。「設定 → Bluetooth接続 → 最近使ったAtom」は利用履歴を表示するだけです。既存の履歴は引き継ぎます。履歴がなくてもブラウザの機器選択と本体の認証で接続できます。
- スマホOSのボンド（ペアリング情報）とブラウザの接続許可は別管理です。OSでペアリング済みでもブラウザでは明示的な機器選択が必要な場合があります。OSのペアリング解除は、端末のBluetooth設定にAtomが表示される場合はそこで行います。
- 本体のペアリング受付制限と暗号化は維持し、認証済みGATTで48-bit個体IDを読み取ります。既知のブラウザIDが違う個体IDを返す場合や、選択画面で得た固有名と本体の固有名が一致しない場合は打鍵不可とします。複数台のある場所では接続先PCと本体名を確認してください。旧ファームウェアは個体IDと受付制限に未対応です。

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
- 校閲モデル：設定からGPT-5.4 mini、GPT-5.4、GPT-6.2 Sol（低思考）、Luna → 6.2 Sol、Jev → 6.2 Solを選択可能。高速判定は音声入力のAI校閲時だけ行う。選んだ判定モデル（OpenAI Decisions API gpt-6-luna または TypeSafe AI jev-1.16.0）に同じ質問で自然さと誤認識の疑いを評価させ、判定モデルごとの暫定閾値（Luna: 自然さ0.98以上・疑い0.02以下、Jev: 自然さ0.85以上・疑い0.60以下）を両方満たす場合にのみ原文を保持。Jevは数値を含む文も判定し、通過時は変更せず原文を使用する。Lunaの数値バイパスは維持する。明示的な要確認箇所、判定不能・APIエラーはSolに回す。手動校閲・紹介状はSolで生成する。Jevの暫定閾値は固定の架空正常文8件・誤認識文8件で照合し、取得したスコア上では正常文8件が通過、誤認識文8件はすべてSolへ。モデルの推定スコアは実際の確率や医学的正しさを保証せず、未検証の誤認識を見逃す可能性がある。Lunaの閾値は変更していない。モデル選択は端末保存し、既存の選択は変更しない。個人API Workerも同じ版へ更新する（公開URLの応答に Decisions and Jev auto routing enabled と表示）。Lunaには追加キー不要、Jevには別途TypeSafe AIのAPIキーが必要。
- 長押し録音のJev校閲：全文（最大1800字）を番号付きの文・区間として1回のJevリクエストにまとめ、共通の判定基準と前後文脈を共有する。句点や改行で区切り、異常な区間のみ6.2 Solへ（隣接区間を結合し、離れた区間は最大3並列）。全通過ならSolは0回。判定失敗の範囲はSolに回し、校閲自体が失敗したら原文を保持する。通常の長押し録音は録音1回＝履歴1件・送信1回。ⓘでは各区間の認識原文とJev判定・スコアを並べ、Sol校閲がある場合は実際の校閲結果を表示する（複数区間をまとめた校閲は範囲を明示）。API回数、処理時間、集計トークンと概算費用は折りたたみ表示する。録音全体の重複表示は削除する。区間別本文を返さない旧版のAPIのみ、録音全体を折りたたみ表示する。ロック中のリアルタイム認識・手動校閲は従来通り。新しい一括判定の医学的精度は未検証のため架空文で確認する。
- Jevの設定：任意。https://console.typesafe.ai/ でAPIキーを発行し、Billingで利用枠を設定する。Zero Data Retentionを有効化し、個人API WorkerのVariables and Secretsに `TYPESAFE_API_KEY`（Secret）を登録して配信する。キーをブラウザやGitHubに入力しない。再読み込みして「Jev → 6.2 Sol」を選択すると、判定対象の文章と同一録音内の参考文だけをTypeSafe AIに送信する。日付・数値を含む文もJevで判定し、閾値未達・判定エラーはSolへ回す。音声本文はOpenAIで認識する。利用状況・診断に処理時間と判定時間を表示し、履歴には使用モデルを表示する。Jevの概算費用は標準単価で計算する。モデル選択の下の「Jev接続テスト」は、患者情報を含まない固定の挨拶文だけで1回API判定し、HTTPエラー・応答形式・タイムアウト・判定値・経過時間を表示する。Solによる追加校閲や自動再試行は行わない。同じ設定にある「判定精度の検証」では、架空の正常文10件・誤認識文10件（数値を含む4件）を一度ずつ判定し、自然さ・誤認識疑いの値と経過時間を表示する（最大20回のJev利用、追加校閲なし）。通常の判定失敗にもエラー種別を表示する。利用者自身でデータ保持・契約・医療機関の方針を確認し、架空の文章で比較する。
- 音声履歴のⓘ：履歴本体はタップで再送信、横のⓘは区間ごとの認識原文・判定スコア・閾値・校閲結果を表示し、処理の集計は折りたたむ。送信状態は履歴本体で確認する。追加API呼び出しや再判定は行わず、既存のセッション内履歴に保持する。判定スコアには対応版の個人API Workerが必要（公開URLに Jev diagnostics v8 と表示）。
- リアルタイム校閲 v4：Sol音声校閲の固定指示をGPT-6系トークナイザーで1,137 tokensに圧縮（旧1,939）。固定のdeveloperメッセージ末尾だけを30分の明示キャッシュ対象とし、口述本文・前後の発話は対象外。ⓘに実際の入力・出力・キャッシュ再利用・書き込みトークン（APIが返した場合）と概算費用を表示。Solの概算は標準単価の通常・キャッシュ読取・30分書込を区別する。旧版および欠損値では割引を推定しない。明確な言い直し・同内容の重複・言いよどみを整理し、独立した医学的情報・異なる数値・左右・薬剤の推測による削除は行わない。明白な言い直しは高速判定を省略してSolへ直接送る。それ以外の高速判定にも口述の自然さを含める。同じ録音の直前最大3発話（最大360字）と、既に確定した直後の発話（最大180字）を参考として送る。明確な検査名・医学用語の音声誤変換には不要な確認マーカーを付けない。自動送信ON時は要確認の文も送信して警告を履歴に保持する。成功した校閲結果をそのまま自動送信する（数値・単位の差分は画面上の警告のみで、原文への差し戻しは行わない）。病名・左右等の文字列だけを比較する独立した医学的意味チェックは廃止し、情報保持はAI校閲プロンプトで指示する。認識原文と送信内容はⓘで比較できる。未確定、API失敗、送信結果不明は自動送信を停止する。手動で確認・編集・送信できる。新プロンプトと認識用語ヒントを利用するには個人API Workerも更新する（公開URLの応答に Voice review v4 と表示）。診療上の正確性を保証する機能ではない。
- 音声履歴のⓘ → 処理時間・トークン・費用では、録音単位の音声認識、判定（Jev/Luna）、校閲（Sol等）と合計の概算を表示する。録音固定時は長押しとリアルタイムに分けて集計し、同じ録音の複数の吹き出しは同じ録音合計を共有する。既存の月間概算と同じ標準単価・1ドル150円換算で、未取得の費用は取得分のみ、録音中は途中集計と明示する。追加API呼び出しや月間費用の二重計上は行わない。
- 音声認識プロンプト v3：長押し録音（gpt-transcribe）とリアルタイム（gpt-live-transcribe）で共通の、医学的口述の文体・事実の保持・句点・単位・明らかな言い直し整理に絞った認識用指示を使用する。具体的な医学用語や定型挨拶はすべて設定欄の医学用語ヒント（keywords）として管理し、隠れた固定キーワードは持たない。初期語彙は頻出・誤認識しやすい語を追加し、旧初期リストを変更していない端末だけ一度移行する。編集済みリスト・空欄は保持する。用語の追加・削除は設定欄で直接編集し、自動保存される（最大40語・500字）。空欄ならkeywordsを送信しない。重複とAPI非対応文字を含む項目は送信しない。Jev・Solの校閲条件とプロンプトは変更しない。実音声での認識率・判定通過率の改善は未検証。
- 句点の整形：録音・リアルタイム両方の認識プロンプトに、体言止めは句点なし・述語のある文は句点ありの指示を入れる。明確な医学的名詞句（完全房室ブロック、ペースメーカー留置など）の行末・発話末の句点だけも後処理で除去する。文中の区切り、疑問符や通常文の句点は維持し、追加API呼び出しはしない。
- 本体：接続時に配信版を確認し、より新しい版があれば設定の更新画面を表示する。利用者が更新ボタンを押したときだけBluetoothで転送する。配信情報と署名済み公開用ファイルは `firmware/distribution/` に置く。個人用ファイルの手動更新も残す。
- `firmware/` はC124試験版のサニタイズ済みソース。OTA 1004以降はPIN不要の暗号化ペアリングに対応。OTA 1006からWindows送信前のIME操作はOFF専用キーに固定（検証・切替設定は廃止）。電子カルテやATOKがOFFキーに反応しない場合は、PC側で手動でIMEをOFFにしてから送信する。 OTA 1007から、Bluetooth未接続時の待機LEDは消灯し、認証済み接続時は初回送信を待たず入力モード色で点灯する。ペアリング中の点滅と入力中の表示は維持。初期ペアリング時のMITM耐性はないため、信頼できる環境で初回ペアリングする。配信開始前にコンパイル・署名・実機検証が必要。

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



# Gatewayの起動と接続

## ローカル起動

Node.js 24とDocker Composeを使用します。リポジトリのルートで次を実行します。

```sh
cp .env.example .env
openssl rand -hex 32
```

`.env` の `SESSION_SECRET` に生成した値を設定します。ローカル管理画面を試す場合は `LOCAL_ADMIN_TOKEN` にも別の値を設定します。いずれも32文字以上が必要です。

```sh
docker compose up --build
```

PostgreSQL、マイグレーション、Gatewayの順に起動します。管理画面は <http://127.0.0.1:3200/> です。開発用トークンを入力してログインできます。生成には利用するプロバイダーの認証情報が必要です。

### ホットリロードを使う場合

ComposeでGatewayを起動している場合は先に `docker compose down` で停止します。`.env` の `APP_ORIGIN` は `http://127.0.0.1:5174` にします。

```sh
docker compose up -d postgres
npm ci
npm run db:generate
npm run db:deploy
npm run dev
```

管理画面は <http://127.0.0.1:5174/>、APIは <http://127.0.0.1:3200/> です。Viteが `/api` と `/v1` をAPIに転送します。静的ビルドをAPIと同じポートで配信する場合は `APP_ORIGIN` をAPIのオリジンに合わせ、`npm run build` と `npm start` を実行します。

## 固定キーからJWTへの移行

1. IdPでERPサーバーの接続アプリを登録します。IdPに `AI_GATEWAY_CLIENTS=http://localhost:9000|example-app` と `OAUTH_AUDIENCE=aiquis-ai-gateway` を設定します。左側は対象環境のIssuer、右側はERPのClient IDです。
2. Gatewayに `OAUTH_ISSUER` と `OAUTH_AUDIENCE` を設定します。本番はHTTPS必須です。環境ごとのIssuerはパスまで含めます。GatewayからIssuer直下の `/jwks` にアクセスできるようにしてください。コンテナ内のlocalhostはそのコンテナ自身です。ローカルIdPを使う場合はAPIもホスト上で起動してください。
3. 各ルートの旧 `tokenEnv` を `clientId` に置き換え、ERPとGatewayを同時に切り替えて旧固定キーを削除します。旧形式へのフォールバックはありません。管理画面のOIDC設定とAIプロバイダーのキーは引き続き使用します。

## ERP APIからの呼び出し

受注明細のアクセス権をERPで検証し、必要最小限の情報を送ります。以下は `.env.example` に対応する例です。ERPサーバー側にのみIdPの `CLIENT_ID` と `CLIENT_SECRET` をセットします。接続先のモデルによって料金が発生します。

```sh
OAUTH_ISSUER=http://localhost:9000
ACCESS_TOKEN=$(curl -fsS -u "$CLIENT_ID:$CLIENT_SECRET" "$OAUTH_ISSUER/token" \
  -d 'grant_type=client_credentials&scope=ai.invoke' | jq -er '.access_token') || exit 1
curl -N http://127.0.0.1:3200/v1/chat/completions \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'X-Organization-Id: example' \
  -H 'X-Project-Id: sales' \
  -H 'X-Purpose: order-draft' \
  -H 'X-Actor-Id: employee-42' \
  -d '{
    "messages": [{"role":"user","content":"コピー用紙10箱の受注確認メールを下書きしてください。"}],
    "max_completion_tokens": 512,
    "stream": true,
    "stream_options": {"include_usage": true}
  }'
```

- ERPサーバーは有効期限（300秒）の前に新しいJWTを取得します。Gatewayは署名・発行元・宛先・期限・ai.invokeスコープを検証し、JWTのClient IDと組織・プロジェクト・用途を照合します。実行者IDは認証済みERPが申告し、Gatewayは利用記録に残します。ブラウザーにトークンを渡さないでください。
- OpenAI Chat Completions形式のテキスト生成に対応します。`messages` は先頭の任意の `system` と `user`・`assistant` の最大100件です。`model` を省略すると設定された既定モデルを使います。出力上限は `max_completion_tokens` または `max_tokens` の一方のみ指定できます。画像、ツール呼び出しなど未対応の項目は400になります。
- `stream` の既定値は `false` です。通常応答はJSON、ストリーミングはSSEで、正常終了時には `[DONE]` を送ります。開始後に失敗した場合は `error` を含むイベントを返します。未完の文案を確定しないでください。
- `X-Request-Id` をERPの監査ログに残すと、管理画面のリクエスト履歴から対応する記録を検索できます。

| HTTP | 主な原因 |
| --- | --- |
| 400 / 413 | 形式不正、出力上限超過、入力長超過、リクエスト全体が1 MiB超 |
| 401 / 403 | 認証情報が無効、許可されていない組織・プロジェクト・用途・モデル |
| 429 | 直近60秒の上限、月間予算、プロバイダー側の利用制限。詳細は `error.code` を参照 |
| 502 / 503 / 504 | プロバイダー通信・応答の異常、接続設定不足・内部障害、タイムアウト |

## 接続設定と利用制限

- `MODELS` はモデルID、プロバイダー、入出力それぞれの100万トークンあたりのUSD単価です。サンプルの単価は説明用です。実際の契約と利用可能なモデルIDに置き換えてください。OpenAIは `OPENAI_API_KEY`、Anthropicは `ANTHROPIC_API_KEY`、Googleは `GEMINI_API_KEY` を使います。
- `ROUTES` は組織・プロジェクト・用途ごとの設定です。`clientId` はこの用途を許可するERPのClient IDです。`models` に許可するIDを並べ、先頭を初期の既定値にします。複数の用途で同じ組織やプロジェクトを参照する場合、初期予算を一致させます。
- 利用可能なモデルとERPトークンの割り当ては起動時に読み込みます。既定モデル、月間予算（USD）、毎分のリクエスト数、入力バイト数、出力トークン上限は初回にDBへ登録し、以後は管理画面の設定を優先します。利用中のモデルを削除する前に、既定モデルを変更してください。
- 予算はUTCの月別に集計します。入力のUTF-8バイト数とメッセージ数、出力上限から費用を見積もり、組織・プロジェクト両方の枠内に収まる場合だけ送信します。応答後に報告された使用量で精算し、使用量が分からない場合や課金の有無が不明な障害では予約額を当月の集計に残します。概算費用はキャッシュ割引や段階料金を考慮せず、請求額の厳密な上限を保証しません。
- 外部通信のタイムアウトは90秒です。通常は再試行しません。用途に `"retryOnRateLimit": true` を設定すると生成前のHTTP 429に限り同じモデルで1回再試行します。`"fallback": "許可した別のモデルID"` で、429時の代替先を1つ設定できます。外部送信先が変わるため、承認されたモデルだけを指定してください。

## 本番配備

1. 企業・環境別のPostgreSQLに `ai_gateway` スキーマを用意します。マイグレーション用とアプリ用のDBユーザーの権限を分け、両方の `DATABASE_URL` に `schema=ai_gateway` を指定します。ComposeのDB設定はローカル専用です。
2. 企業側で採用するリリースを固定し、対応するDBアーカイブを展開します。Prisma 7.10.1を導入した環境で `npx prisma migrate deploy --config <展開先>/prisma.config.ts` を実行し、成功後に同じ版のコンテナを配備します。コンテナ起動時にはDDLを実行しません。
3. `NODE_ENV=production`、HTTPSの `APP_ORIGIN`、アプリ用DB接続先、モデル・用途の設定を渡します。秘密情報は配備環境の秘密情報ストアから環境変数へ注入します。`LOCAL_ADMIN_TOKEN` は設定できません。
4. AIQUIS IdPにコールバックURL `<APP_ORIGIN>/api/auth/callback` を登録します。`OIDC_ISSUER`、`OIDC_CLIENT_ID`、`OIDC_CLIENT_SECRET` と、管理者の `sub` をカンマで区切った `ADMIN_SUBJECTS` を設定します。管理者はこの企業の全プロジェクトの利用記録を閲覧・設定できます。ログインは認可コードフローとPKCEを使い、セッションは1時間です。
5. `GET /healthz` で起動を確認します。SSEを中継するプロキシでは応答のバッファリングを無効にします。

## 開発とリリース

- モデル変更時は開発DBで `npm run db:dev -- --name 変更名` を実行し、生成されたマイグレーションをコミットします。適用済みファイルは変更しません。
- `npm run lint`、`npm run typecheck`、`npm run build` で確認します。
- GitHub Actionsは `v1.2.3` 形式のタグで `ghcr.io/mailboost/aiquis-ai-gateway:<タグ>` と `aiquis-ai-gateway-db-<タグ>.tar.gz` を同じリビジョンから作成し、DBアーカイブをGitHub Releasesへ添付します。

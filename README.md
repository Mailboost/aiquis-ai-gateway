# AIQUIS AI Gateway

企業ごとのERPから **GPT・Claude・Gemini** を共通のAPIで呼び出すためのサービスです。どの業務でどのモデルを使えるか、どれだけ使ったか、予算にどれだけ余裕があるかを企業ごとに管理します。

> **設計段階です。** このREADMEは実装予定の構成を示します。初期版ではテキスト生成APIと利用管理を優先し、その後に管理画面を追加します。現時点ではAPI、管理画面、配布用イメージは未提供です。

## 対応モデル

| モデル | 提供元 | 接続先の公式資料 |
| --- | --- | --- |
| GPT | OpenAI | [OpenAI API](https://developers.openai.com/api/docs/guides/text/) |
| Claude | Anthropic | [Claude API](https://platform.claude.com/docs/en/api/messages/create) |
| Gemini | Google | [Gemini API](https://ai.google.dev/gemini-api/docs/text-generation) |

ERPは「受注確認メールの下書き」などの用途を指定します。Gatewayはその用途に許可されたモデルを選び、各プロバイダーのAPIに合わせてリクエストと応答を変換します。具体的なモデルIDと利用上限は導入企業・環境ごとに設定します。

## システム構成

各社の環境にGatewayを配備し、ERP APIと別のコンテナで動かします。次の図は1社・1環境の構成です。

```mermaid
flowchart LR
    subgraph Company["導入企業の環境"]
        ERP["ERP API"] -->|用途と必要なデータ| GW["AI Gateway API"]
        Admin["管理画面"] -->|利用状況・設定| GW
        Admin -->|ログイン| IdP["AIQUIS IdP"]
        subgraph DB["PostgreSQL"]
            App[("app")]
            AI[("ai_gateway")]
        end
        ERP --> App
        GW --> AI
    end
    GW --> GPT["OpenAI · GPT"]
    GW --> Claude["Anthropic · Claude"]
    GW --> Gemini["Google · Gemini"]
```

### 受注確認メールの下書きを作る例

1. **ERP API** が利用者の権限と受注の所属を確認し、商品名や数量など、文案に必要な項目だけを取り出します。
2. **Gateway API** が呼び出し元を認証し、組織・プロジェクト・用途に応じてモデルと利用上限を確認します。許可されていない場合は外部に送信しません。
3. **Gateway API** が選択したプロバイダーへ生成を依頼し、利用量を記録して文案をERPに返します。
4. **ERP** が下書きを表示します。送信するかどうかは利用者が決めます。生成に失敗しても受注データは変わりません。

## 機能一覧

| 段階 | 機能 | 内容 |
| --- | --- | --- |
| 初期版 | 共通API | OpenAI互換のチャット形式でテキスト生成を受け付け、通常応答とストリーミングに対応 |
| 初期版 | モデル選択 | 用途別にGPT・Claude・Geminiの利用可否と既定モデルを設定 |
| 初期版 | 認証・認可 | ERP APIの認証情報を検証し、呼び出し可能な組織・プロジェクト・用途を照合 |
| 初期版 | 認証情報の管理 | プロバイダーのAPIキーを企業・環境ごとに秘密情報ストアから取得 |
| 初期版 | 利用制限 | リクエスト頻度、入力長、出力トークン数、組織・プロジェクト別の予算を確認 |
| 初期版 | 利用記録・費用集計 | モデル別の利用回数、取得できたトークン数、設定単価に基づく概算費用を集計 |
| 初期版 | エラー処理 | 権限不足・上限超過・タイムアウト・プロバイダー障害を区別してERPに通知 |
| 拡張 | 管理画面 | AIQUIS IdPでログインし、利用履歴の検索、費用の確認、モデル・予算の設定変更を行う |
| 拡張 | 再試行・代替モデル | 二重課金や重複出力を考慮し、再試行の条件と切り替えを許可するモデルを用途別に設定 |

利用記録にはリクエストID、実行者ID、組織・プロジェクト、用途、モデル、成否、所要時間を含めます。プロンプト本文・生成文・認証情報は既定でログに残しません。ERPの監査ログとはリクエストIDで関連付けます。

## ディレクトリ構成（予定）

```text
aiquis-ai-gateway/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── presentation/       # Honoのルート、入力検証、応答形式
│   │   │   ├── application/        # 生成依頼、利用記録、費用集計
│   │   │   ├── domain/             # モデルの選択条件、予算、利用制限
│   │   │   └── infrastructure/     # DB・外部サービスとの接続
│   │   │       └── providers/
│   │   │           ├── openai/
│   │   │           ├── anthropic/
│   │   │           └── google/
│   │   ├── tests/
│   │   └── Dockerfile
│   └── web/                        # 管理画面（拡張）
│       └── src/
├── packages/
│   └── db/
│       ├── prisma.config.ts
│       └── prisma/
│           ├── schema.prisma       # ai_gateway のモデル定義
│           └── migrations/         # Gatewayの変更履歴
├── .github/
│   └── workflows/                  # CI・リリース
├── compose.yaml                    # ローカル開発環境
├── package.json
└── README.md
```

## 技術スタック（予定）

### バックエンド（`apps/api`）

**レイヤードアーキテクチャ**を採用します。モデル選択や予算判定のルールをドメイン層に置き、プロバイダーごとの通信仕様はインフラストラクチャ層に閉じ込めます。

| 用途 | 技術 |
| --- | --- |
| 言語・ランタイム | TypeScript、Node.js |
| HTTP API・入力検証 | Hono、Zod |
| ストリーミング | Server-Sent Events（SSE） |
| データベース | PostgreSQL |
| DB操作・マイグレーション | Prisma Client、Prisma Migrate |

### フロントエンド（`apps/web`）

| 用途 | 技術 |
| --- | --- |
| 言語・UI・ビルド | TypeScript、React、Vite |
| 画面遷移・データ取得 | TanStack Router、TanStack Query |
| UI部品・レイアウト | Astryx、Tailwind CSS |
| 管理者ログイン | AIQUIS IdP（OpenID Connect） |

### 開発環境

npm workspacesで依存関係を管理し、Docker Composeで開発用のAPIとPostgreSQLを起動します。アプリのDB操作にはPrisma Clientを使用し、生SQLは書きません。画面にはAstryxとTailwind CSSを使い、独自CSSは追加しません。

### Lint・CI

GitHub ActionsでOxlint、型チェック、テスト、ビルドを実行します。テストでは各プロバイダーの応答を模擬し、上限超過時の送信拒否や、障害時のエラー変換も確認します。

### インフラ

DockerイメージをGitHub Container Registryに配布します。AWS・Azureのリソースは各社のERPリポジトリでTerraformを使って環境別に管理します。

## 企業ごとの配布とマイグレーション

| 管理場所 | 担当する作業 |
| --- | --- |
| 共通リポジトリ（本リポジトリ） | Gateway本体を開発し、Dockerイメージと対応するPrismaスキーマ・マイグレーション一式を同じバージョンで配布する |
| 各社のERPリポジトリ | 利用するバージョンを固定し、変更内容のレビュー、環境ごとの承認、DB更新とコンテナの配備を行う |

各社のPostgreSQLをERP・IdPと共有し、Gatewayは専用のDBユーザーで `ai_gateway` スキーマだけを読み書きします。ERPの受注テーブルやIdPのユーザーテーブルには直接アクセスしません。

各社のGitHub Actionsから、IdP・Gateway・ERPそれぞれの `prisma migrate deploy` を順に実行します。実行と承認は一か所にまとめ、適用履歴はスキーマごとに保持します。公開済みのマイグレーションは変更せず、修正は新しいマイグレーションとして追加します。

## 関連資料

- [AIQUIS開発ガイドのAI Gateway設計案](https://github.com/Mailboost/aiquis-app-template/blob/main/docs/common/ai-gateway.md)

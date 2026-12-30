# 言語仕様索引

仕様書の各章を，調べたい対象から引けます．設計には実装前の項目も含まれます．今使える機能を確認するときは，まず [S0 早見表](/ja/learn/s0/) か [構文と節](/ja/learn/syntax/) を開き，実際の例と照らし合わせてください．

## 記法と評価 {#source}

[00 · 設計の考え方](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/00-design.md)

[01 · 開発プロファイル](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/01-profile.md)

[02 · 束縛と評価](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/02-language.md)

[03 · ソースの表記](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/03-syntax.md)

[04 · 型付きの節と定義](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/04-typed-clauses.md)

[05 · 縦棒とビット論理和](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/05-bars.md)

[06 · 純粋なガード](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/06-guards.md)

[07 · 構築と既定値](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/07-defaults.md)

[08 · 再帰と生産性](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/08-recursion.md)


## 型と証明 {#proof}

[09 · 型と証明](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/09-types.md)

[10 · elaboration と証拠](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/10-elaboration.md)

[11 · 宇宙と変換](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/11-levels.md)

[12 · カーネルの検査](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/12-kernel.md)

[13 · 証明ソルバ](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/13-solver.md)


## 値とインターフェイス {#values}

[14 · 数とテキスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/14-data.md)

[15 · 数値型](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/15-numeric.md)

[16 · 整数除算](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/16-division.md)

[17 · モジュールの契約](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/17-library.md)

[18 · 可視性と配置](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/18-interfaces.md)

[19 · ライブラリの契約](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/19-services.md)

[20 · 標準操作の索引](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/20-std-crosswalk.md)


## 所有権とメモリ {#memory}

[21 · エフェクトと資源](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/21-resources.md)

[22 · メモリモデル](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/22-memory.md)

[23 · アドレスとアクセス権](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/23-provenance.md)

[24 · 値の妥当性と配置](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/24-layout.md)

[25 · インプレース構築](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/25-placement.md)

[26 · 部分ムーブと破棄](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/26-destruction.md)

[27 · 所有値の転送](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/27-transport.md)


## エフェクトと実行 {#effects}

[28 · 計算と状態](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/28-computation.md)

[29 · 構造化並行処理](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/29-concurrency.md)

[30 · インタプリタと実行](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/30-execution.md)

[31 · コストの照会](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/31-cost.md)


## ビルドと連携 {#tools}

[32 · 実装と互換性](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/32-toolchain.md)

[33 · セルフホスト](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/33-build.md)

[34 · 成果物と再利用](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/34-artifacts.md)

[35 · 外部境界](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/35-abi.md)

[36 · 言語間連携と独立実行](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/36-freestanding.md)


## 設計判断と未決事項 {#decisions}

[37 · 設計判断](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/37-decisions.md)

[38 · 規則対応表](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/38-rules.md)

[39 · 未決事項](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/39-open.md)


## リフレクションとライブラリ {#libraries}

[40 · リフレクションと生成](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/40-reflection.md)

[41 · 形式判断と証拠](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/41-semantics.md)

[42 · 推論と多重定義](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/42-inference.md)

[43 · 標準操作の分類](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/43-operations.md)

[44 · パッケージ解決と配布](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/44-packages.md)

[45 · デバッグと計測](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/45-inspection.md)

[46 · ライブラリの法則](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/46-library-laws.md)

[47 · 貼り合わせた型](https://github.com/lyren-lang/lyren/blob/main/lyren/.x/spec/47-glued-types.md)

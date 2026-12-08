---
name: study-rpg-add-character
description: "Study RPGでNPC・立て札・モンスターの種類やマップ上の個体を追加・変更する。台詞と振り仮名、外見、巡回・追跡・逃走の設定および新しい移動・戦闘型を扱う。"
---

# Study RPGに住人・モンスターを追加する

1. [住人の種類](../../../src/content/residents.js) から近い種類を選ぶ。名前・絵・標準の移動や能力が共通なら既存を使う。何箇所にも置く新種なら `RESIDENT_TEMPLATES` に共通値を一度だけ追加する。
2. 目的の [区画](../../../src/content/regions/index.js) の `residents` に `placeResident('droplet', { id: 'south-drop-01', x: 12, y: 21, ... })` の形で置く。既存の個体IDを変えない。倒した敵を保存する `defeated` は個体IDを使う。
3. 会話や立て札は `kind: 'talk'`、戦闘相手は `kind: 'foe'`。会話の題と各行のすべての漢字に `豊洲(とよす)` のように読みを書く。国語クイズの出題にふりがなを勝手に足さない。
4. 巡回・追跡・逃走は `movement` にそれぞれ `patrol`、`chase`、`flee` を指定する。`interval` は移動間隔のミリ秒、`notice` はマンハッタン距離のマス数。`patrol` に通れる一連のマスを置く。動かない場合は `movement` を指定しない。
5. 戦う敵は `hp`、`power`、`level`、`element`（`fire`、`water`、`grass`）、防御クイズの `subject`、`gold`、`exp`、`backdrop` を設定する。重要な対戦で一撃を防ぐなら `instantDefeatImmune: true`。歩行と戦闘で使う画像は [ACTOR_ART](../../../src/content/art.js) に登録する。絵を作る場合は `study-rpg-art` を使う。

## 新しい動きや戦い方を作る場合

- [移動型と戦闘型の追加手順](references/behavior.md)を読む。新型は登録先を修正し、テンプレートか個体では型名を指す。既存の型の値は変えない。
- 会話以外の操作をする住人は `study-rpg-add-gimmick` の種類を登録し、個体の `kind` に指定できる。話しかけるだけの変更を、移動や戦闘の変更に広げない。

## 確認

- プロジェクト直下で `npm.cmd test`、`npm.cmd run build` を実行する。画面で初期位置、巡回、追跡・逃走、会話または戦闘開始を確認する。動かない場合は移動型、間隔、経路、メニューや会話を閉じているかを確認する。
- 台詞の一文字送りと読みが一緒に出ることを確かめる。追跡する敵（`kind: 'foe'` と `movement: 'chase'`）だけは、発見時の「！」と双方からの接触戦闘を確認する。それ以外の敵は中央ボタンで戦闘を始める。公開・プッシュは依頼されたときだけ行う。

# 新しい移動型・敵の戦闘型

## フィールド移動

1. `src/field/movement.js` の `MOVEMENT_TYPES` に型を足す。`{ npc, player, gap, free, neighbors, stepToward }` を受け取る。`gap` はマンハッタン距離。`stepToward` は条件を満たす到達地点への最初の一マスを返す。
2. `{ step: { x, y } }`、`{ face: 'up' }`、または `{}` を返す。座標を直接書き換えない。共通処理が衝突と飛び越えを防ぎ、向きを反映する。
3. テンプレートに新しい `movement` 名と正の `interval` を指定する。巡回が不要な型に巡回点は要らない。`test/field.test.js` に歩行・停止・衝突の例を追加する。

追跡する敵は発見時の `alerted` と接触時の `contact` を返す。プレイヤーと敵の座標を重ねず、探索の入力と住人タイマーから同じ戦闘開始処理に渡す。

## 敵の戦い方

既存のわざで組むときは `battlePlan: { cycle: ['big-wave', 'water-shot'] }` を敵に指定する。体力に応じて一回だけ使うわざは `onceBelow: { fraction: .5, skill: 'leaf-renew' }`。技の再利用では敵に個別の描画を足さず、`ENEMY_SKILLS` 側でため色・飛び道具・揺れを指定する。

1. `src/battle/enemy-patterns.js` の `ENEMY_PATTERNS` に型を足す。`choose(battle)` が行動を選ぶ。通常攻撃は `ENEMY_PATTERNS.standard.choose(battle)` を使う。
2. まったく新しい行動は同ファイルの `ENEMY_ACTIONS` に登録する。`message(move, battle)` と `run(move, context)` を定義する。`context.hitPlayer(amount)`、`context.restoreEnemy(amount)`、`context.arena` を利用できる。防御問題を出せる行動だけ `defensible: true` と防御問題の科目 `defenseSubject` を指定する。
3. 次のプレイヤー攻撃に影響する盾などは `battle.memory` に置く。標準のダメージを変える型だけ `playerHit(skill, battle, player, rng)` を定義し、標準結果の必要な項目だけを変える。結果は `{ weak, critical, multiplier, damage, instant, gearBonus }`。敵の攻撃には任意の `element` を付けると、対応する装備の軽減が働く。
4. 敵に `battlePattern` を指定する。未指定なら `standard`。`enemyTurns` はクイズ正解後に敵が生き残ったときの行動回数。不正解直後の反撃はこのカウントと防御抽選に入らない。既存の「被弾してからまちがいノート」の順は保つ。
5. `test/enemy-patterns.test.js` の盾の試験を見て、新しい型の発動条件、ダメージ、防御の扱いを確認する。戦闘用の一時状態をローカル保存に追加する必要はない。

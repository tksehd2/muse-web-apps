# フィールド動作の追加手順

実装先は `src/field/interactions.js` の `FIELD_TYPES`。水辺の動作は一丁目の運河で実際に使っている。

1. 種類に `label`、`icon`、`run(target, context)` を定義する。中央の絵を新しく描くなら、固有の `icon` 名とともに、ソース内の静的なSVGの中身を `svg` に指定する。台詞や入力値をSVGに挿入しない。
2. 絵のある仕掛けは配置の `asset` に [PROP_ART](../../../../src/content/art.js) のキーを使う。状態で絵が変わるなら種類の `texture(target, state, now)` が別のキーを返すようにする。初回から表示する物には初期状態の素材を返す。
3. 盤面の絵や音は `context.worldEffect(effect, target)`、`context.floatAt(x, y, text)`、`context.playSound(name)` を使う。`worldEffect` のコールバックには描画用のシーンが渡る。`scene.tileAnchor(x, y)` でマスを足元の描画座標に変換する。
4. 時間のかかる演出は完了まで続く `Promise` を `run` から返す。同じ仕掛けが動作中なら再度押しても実行されない。演出が中断されたときも完了を通知し、同じ場所を押せなくなるのを防ぐ。
5. 保存が必要なら `context.state.field[target.id]` に保存可能な値を書き、`context.fieldChanged()` で再描画と保存を行う。`blocks(target, state)` で状態に応じた通行を判定できる。時刻で変化する絵は `refreshAt(target, state)` に次の変化のUNIX時刻を返す。

## 水辺の例

`src/field/interactions.js` の `FIELD_TYPES.fishFeed` と、[`playFishFeed`](../../../../src/field/fish-feed.js) を読む。同じ動作なら登録し直さず、他の区画に `kind: 'fishFeed'` を置くだけでよい。

```js
fishFeed: {
  label: 'えさを投げる',
  icon: 'fish-feed',
  svg: '<path d="M3 12q5-6 11-4l6-3v14l-6-3q-6 2-11-4Zm4 0h.1"/>',
  run: (target, context) => context.worldEffect(playFishFeed, target),
},
```

区画ファイルの `interactables` に置く例。`x, y` は立つ場所。`markerAt` は表示の場所。`splash` は `playFishFeed` が読む演出用の場所で、共通処理は水に入れるかどうかを変更しない。

```js
{ kind: 'fishFeed', id: 'north-fish-feed', x: 19, y: -7, trigger: 'tile',
  requiresFacing: 'right', asset: 'fish-feed-spot', markerAt: { x: 20, y: -7 }, splash: { x: 21, y: -7 } }
```

演出では `tileAnchor(target.splash.x, target.splash.y)` に水紋と魚を表示する。[runFieldEffect](../../../../src/field/effects.js) に登録した画像・動き・タイマーは、完了時やマップを離れたときに片づける。この例に所持数や報酬は不要。開始前・途中・完了後の連打と付近の他の対象との優先順位を試す。

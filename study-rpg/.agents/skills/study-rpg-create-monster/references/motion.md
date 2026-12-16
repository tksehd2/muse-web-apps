# 動きから組み立てるモンスター

本編の **content/monsters.js** に定義を置く。実装の基準は **engine/foe-motion.js** の validateFoeClips、createFoePlayer、createClipFoe。フィールドと戦闘では **engine/foes.js** の createFoeSprite、updateFoeSprite、playFoeAction が同じ個体を扱う。既存機能で表せる動きを game.js に敵名で分岐させない。

## 部品を決める例

|そらの例|動かし方|本体込みの画像数|
|---|---|---:|
|shizuku|手足を残し、足裏を支点に体をつぶして跳ねる。着地の伸縮と手足の振りを合わせる。|5|
|hinata|顔と手足は回さず、後ろの光だけ自転。攻撃でいったん縮んで広がる。|6|
|kazaguruma|棒を本体にし、手足・回転羽根・顔を別にする。顔は羽根より手前。移動で加速し、予備動作で止める。|7|
|captain|機体、手前の翼、プロペラ、主輪、前輪。尾の後ろに突き出す奥の翼や棒の腕は付けず、手前の翼だけをはばたかせる。離陸時に車輪を内側へたたみ、着地前に下ろす。|5|
|professor|本体に眼鏡と炎を重ねる。手足は付けず、炎の長さと浮き上がりを連動させる。|3|

## 設定の読み方

- 本体の画像は texBase、役割名は base。rig.canvas は [幅,高さ]、rig.pivot は本体の支点。rig.parts は空配列でもよい。各要素は role、tex、hinge を持つ。parent は省略時 base、指定する場合は親を先に宣言。front は親の画像より手前に描く指定。支点はすべて**同じキャンバス左上からの等倍座標**で、親からの差分でも原画のピクセル数でもない。親子の差分は描画時に計算される。
- assets/ に「画像キー＋任意の suffix＋.png」を置く。revision はキャッシュ用でファイル名ではない。画像は役割ごとに揃え、参照は engine/world.js の foeTextureKeys と worldImages で確認する。部品数に配置数を掛けない。
- 本体と子を一緒に傾けるなら angle、当該画像だけを自転させるなら spin。顔を固定したい場合は羽根の画像に含めず、別の役割にする。回転中心と顔の中心が一致することを一周分確かめる。
- rig.clips の idle と attack は必須。move がなければ idle を使う。待機と移動の間は補間され、そこに一つの動作を重ねる。windup はガード問題で待たされるため hold で最後の姿勢を保持できるようにする。**予備動作を通らず直接攻撃する場合もある**。攻撃後は自然に基本姿勢へ戻す。
- guard は敵の「まもる」。主人公のガード成功時には敵は attack を再生する。damage は被弾、defeat と victory は敵側から見た勝敗。loop は繰り返し、hold は終端保持。reset は戦闘終了時に重ねた動作を取り消す指示。拘束中は姿勢を更新しない。
- duration は秒。tracks は役割名ごとの辞書。値は定数か、動作時間を等分して滑らかに補間する配列。x・y は表示単位、angle はラジアンで基本姿勢に加算。scaleX・scaleY・alpha は乗算。spin はラジアン毎秒で、指定時は基本の角速度を置換し、角度は切り替えても積算する。回転・跳躍の最高点に合わせて必要なら rig.hudHeight を指定する。
- 固有音は敵の attackSound と攻撃クリップの events を対にする。at は開始からの**秒数**で 0 以上 duration 未満。登場・待機・移動・勝利のたびに攻撃音を鳴らさない。共通音しか使わない場合は両方不要。

例：顔の後ろで羽根が回り、予備動作で停止してから加速する。数値は記法の例で、素材ごとに合わせる。

```js
{
  texBase: 'foe-example-face', attackSound: 'example-turn',
  rig: {
    canvas: [160, 160], pivot: [80, 80],
    parts: [{role: 'blade', tex: 'foe-example-blade', hinge: [80, 80]}],
    clips: {
      idle: {duration: 1.8, tracks: {blade: {spin: 1}}},
      move: {duration: .8, tracks: {base: {y: [0, -6, 0]}, blade: {spin: 4}}},
      windup: {duration: .26, hold: true, tracks: {blade: {spin: [1, 0]}}},
      attack: {duration: .44, events: [{at: .08, event: 'attackSound'}],
        tracks: {blade: {spin: [0, 14, 6, 1]}}},
    },
  },
}
```

採用前に静止・移動・予備動作・直接攻撃・防御・拘束と解除・勝敗・復帰を実寸で確認。基準姿勢だけでなく回転の途中、圧縮と伸張の両端、鏡映時の顔、足裏や車輪の接地を見る。検証手順は [ワールド検証](../../study-rpg-validate-world/SKILL.md) を参照。

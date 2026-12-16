---
name: study-rpg-create-monster
description: Study RPG の通常敵・ボスの設計、パーツ分割、動作、出題難度、門番と戦闘方向を扱う。既存の敵を置き直すだけの依頼で原画を変更しない。
---

# 敵とボスの制作

[ワールド制作](../study-rpg-create-world/SKILL.md) で承認済みなら再質問しない。未承認ならモチーフ、名前、シルエット、属性、配置数、固有差分、部品・動作・音、出題帯、技と報酬、担当するテープを一覧にしてレビューを受ける。試案の承認と本適用を区別する。

## 絵と動作

- [ワールドマップ](../study-rpg-create-world/references/ワールドマップ.jpg) と拡大図は生息場所やモチーフの構想にだけ使う。通常敵・ボス・パーツの画風は [SCHOOL 原図](../study-rpg-create-world/references/SCHOOL.png) が唯一の基準。制作前に原図を開き、生成のたびに直接参照し、提示・適用前に各案の線、形、色面を原図と目視で照合する。原図がなければ過去の生成画像や採用済み素材で代用せず、制作を止めて確認する。
- 採用済みの原画と背景上の実寸を見比べる。名前を隠して何の物か分かる形、表情や小道具を保つ。原図の矢印や文字、別のテーマに固有な動物の耳・足などは持ち込まない。黄色い丸の手足はえんぴつくん固有。既存デザインを無断で変えない。
- content/monsters.js の FOE_TYPES と engine/foes.js の createFoeSprite / animateWalkingFoe を対で確認。透明 PNG はキー＋suffix＋.png。revision は URL の更新。各パーツを同じ解像度・原点にそろえ、個別にトリミングしない。rig.canvas と hinge は表示座標。原寸2倍でも支点を2倍にしない。
- 2枚式は texBase、texArm、rig.hinge、clickRad。多関節式は texBase と rig.parts に armL、armR、legL、legR の role / tex / hinge。必要時のみ canopy、lid などの追加パーツ。front と描画順を確認し、右腕は攻撃と揺れを別階層で合成。小道具は動く側へ、本体から手足や持ち物の残線を消し、根元だけ裏へ延ばす。motion、stride、pace、lift は既存処理が対応する値を使う。
- 中立、歩行の両端、待機、予備動作、攻撃、復帰を連続再生する。支点のつながり、白い残像、揺れの周期、足の接地、装備とエフェクトを実画面で見る。右にいる敵は左の勇者を向く。右向き原画は通常どおり反転、左向き原画のみ battleFacesLeft: true（magnet 参照）。フィールドの向きまで変えず、各ボスと小道具の左右差を個別に確認。

## 戦闘と配置

- 隣の世界の同規模の敵と比較し、name、element / subject（fire / math、water / english、grass / japanese）、sizeClass、level、hp、power、gold、exp、interval、skillGrade（敵の出題は1〜4）、battlePlan.cycle、必要なら onceBelow と attackSound を決める。技は ENEMY_SKILLS と game.js の executeSkill、ENEMY_PATTERNS、ENEMY_ACTIONS を照合。固有音は [音楽制作](../study-rpg-create-music/SKILL.md) 参照。通常敵の種類と個体数は別に集計。
- ボスは boss、guardOffset、行動周期、属性変化、回復頻度を検討。必要正答数、攻撃と回復の釣り合い、弱点・会心も確認する。placements.js の gate はその出口の端 id。1体1出口、gate 指定時は deg・range なし。未撃破ではテープの操作を出さず、他の出口は独立させる。
- 敵の skillGrade と主人公の tier + 1 を混同しない。v179 の補助技はすべて G2・90G。火の「ためる」は金色のオーラで次の攻撃だけ2倍（重複なし・倍率表示なし）、水は「わきみず」基礎14回復、草は「つるしばり」。拘束はボスにも効き、敵が行動しないターンの終わりに消え、連続成功可能。拘束中に技順と溜めを進めない。敵の「まもる」は次のプレイヤー1ターンで終了。新しいボスもこの条件で戦闘確認し、独自の耐性を勝手に追加しない。
- [ワールド検証](../study-rpg-validate-world/SKILL.md) で技順・関節・門番・実戦を確認。画像や動きの良否は自動判定だけで結論を出さない。

// 敵の行動と表示。新しい動作は rig.clips と任意個の parts、従来の動作は hinge または四肢を使う。
// 支点は表示座標。傘とふた、笛を持つ右腕は本体の手前に描く。
function townRig(id, canvas, motion, clickRad, stride, pace, lift, hinges) {
  const parts = Object.entries(hinges).map(([role, hinge]) => ({
    role, tex: 'foe-' + id + '-' + role, hinge,
    front: role === 'lid' || role === 'canopy' || (role === 'armR' && motion === 'whistle'),
  }));
  return { canvas, motion, clickRad, stride, pace, lift, parts };
}
const OFFICER = {
  kind: 'foe', name: 'おまわりさん', boss: true, sizeClass: '大', guardOffset: 45,
  skillGrade: 3, level: 8, hp: 180, power: 11, gold: 120, exp: 90, interval: 1600,
};
// 腕の付け根と足元は笛・旗の両方で共通の表示座標を使う。
const officerHinges = { armL: [79.5,128], armR: [168,128], legL: [102,182], legR: [146.5,182] };

// 支点は等倍座標。待機・移動に戦闘の動作を加算し、回転速度だけを上書きする。
function skyRig(id, canvas, pivot, parts, clips, hudHeight) {
  return {
    canvas, pivot, hudHeight,
    parts: parts.map(([role,x,y,front=false]) => ({role,tex:'foe-'+id+'-'+role,hinge:[x,y],front})),
    clips: {
      damage: {duration:.24, tracks:{base:{angle:[0,-.09,.045,0],scaleX:[1,.9,1.05,1]}}},
      guard: {duration:.36, tracks:{base:{scaleX:[1,1.1,1],scaleY:[1,.85,1]}}},
      defeat: {duration:.38, hold:true, tracks:{base:{angle:[0,.15,.36],scaleX:[1,1.08,.68],scaleY:[1,.86,.55]}}},
      victory: {duration:.69, loop:true, tracks:{base:{y:[0,-12,0,0,0],angle:[0,.06,0,0,0]}}},
      ...clips,
    },
  };
}
const releaseSound = [{at:.055,event:'attackSound'}];
const skyRigs = {
  // 足裏を支点に伸び縮みする。跳ねたら両手を上げ、着地に合わせて足を戻す。
  shizuku: skyRig('shizuku',[144,120],[72,120],[
    ['armL',38,68],['armR',106,68],['legL',57,92],['legR',87,92],
  ],{
    idle:{duration:1.25,tracks:{base:{scaleX:[1,1.055,1],scaleY:[1,.945,1]},
      armL:{angle:[-.14,.08,-.14]},armR:{angle:[.14,-.08,.14]}}},
    move:{duration:.57,tracks:{base:{y:[0,0,-17,-27,-17,0,0],scaleX:[1,1.19,.88,.97,.91,1.18,1],scaleY:[1,.8,1.11,1.02,1.08,.83,1]},
      armL:{angle:[-.15,-.36,.16,.31,.16,-.36,-.15]},armR:{angle:[.15,.36,-.16,-.31,-.16,.36,.15]},
      legL:{angle:[0,0,.24,.43,.24,0,0]},legR:{angle:[0,0,-.24,-.43,-.24,0,0]}}},
    windup:{duration:.26,hold:true,tracks:{base:{scaleX:[1,1.32],scaleY:[1,.66]},armL:{angle:[0,-.48]},armR:{angle:[0,.48]}}},
    attack:{duration:.39,events:releaseSound,tracks:{base:{x:[0,13,20,3,0],y:[0,-25,-17,0,0],scaleX:[1.32,.8,.92,1.19,1],scaleY:[.66,1.23,1.09,.8,1]},
      armL:{angle:[-.48,.27,.16,-.2,0]},armR:{angle:[.48,-.28,.68,.2,0]},
      legL:{angle:[0,.38,.22,0,0]},legR:{angle:[0,-.38,-.22,0,0]}}},
  },134),
  // 手足を顔の裏に固定し、光だけを独立して回す。
  hinata: skyRig('hinata',[184,150],[92,73],[
    ['armL',39,84],['armR',143,84],['legL',62,103],['legR',114,103],['rays',92,73],
  ],{
    idle:{duration:1.96,tracks:{base:{y:[-4,-13,-4]},rays:{spin:.52},
      armL:{x:16,scaleX:1.38,angle:[-.28,.09,-.28]},armR:{x:-14,scaleX:1.38,angle:[-.09,.28,-.09]},
      legL:{x:9,y:-10,scaleY:1.21,angle:[.06,.27,.06]},legR:{x:-1,y:-10,scaleY:1.21,angle:[-.27,-.06,-.27]}}},
    move:{duration:1.27,tracks:{base:{y:[-5,-19,-5]},rays:{spin:1.08},
      armL:{x:16,scaleX:1.38,angle:[-.48,.17,-.48]},armR:{x:-14,scaleX:1.38,angle:[-.17,.48,-.17]},
      legL:{x:9,y:-10,scaleY:1.21,angle:[.45,-.12,.45]},legR:{x:-1,y:-10,scaleY:1.21,angle:[.12,-.45,.12]}}},
    windup:{duration:.26,hold:true,tracks:{rays:{scaleX:[1,.81],scaleY:[1,.81],spin:[.52,0]}}},
    attack:{duration:.42,tracks:{rays:{scaleX:[.81,1.25,1.09,1],scaleY:[.81,1.25,1.09,1],spin:[0,3,1,.52]},base:{y:[0,-9,-3,0]}}},
  },172),
  // 棒と顔は回さない。手足の付け根は回転羽根の裏側に置く。
  kazaguruma: skyRig('kazaguruma',[180,150],[90,122],[
    ['leftHand',88,103],['rightHand',92,103],['leftFoot',86,120],['rightFoot',94,120],
    ['rotor',90,65,true],['hub',90,65,true],
  ],{
    idle:{duration:1.6,tracks:{rotor:{spin:1.6},leftHand:{angle:[-.57,-.81,-.57]},rightHand:{angle:[.81,.57,.81]},
      leftFoot:{angle:.31},rightFoot:{angle:-.31}}},
    move:{duration:.74,tracks:{rotor:{spin:5.3},base:{y:[0,-1.5,0,-1.5,0]},
      leftHand:{angle:[-.49,-1.04,-.49]},rightHand:{angle:[1.04,.49,1.04]},
      leftFoot:{angle:[.52,.25,-.09,.25,.52],y:[3,-3,0,2,3]},
      rightFoot:{angle:[.09,-.25,-.52,-.25,.09],y:[0,2,3,-3,0]}}},
    windup:{duration:.26,hold:true,tracks:{rotor:{spin:[1.6,0,0]},leftHand:{angle:[0,-.37]},rightHand:{angle:[0,.37]}}},
    attack:{duration:.56,tracks:{rotor:{spin:[0,15,13,7,1.6]},leftHand:{angle:[-.37,.31,0]},rightHand:{angle:[.37,-.31,0]}}},
  },158),
  captain: skyRig('captain',[324,225],[151,154],[
    ['mainGear',110,149],['noseGear',202,156],['wingNear',137,121,true],['propeller',239,114,true],
  ],{
    idle:{duration:1.16,tracks:{wingNear:{angle:[-.23,.24,-.23]},
      propeller:{x:9,spin:8,scaleX:.37}}},
    windup:{duration:.26,hold:true,tracks:{wingNear:{angle:[0,.61]},
      propeller:{spin:[8,17]},base:{angle:[0,-.045]},
      mainGear:{y:[0,-1.8]},noseGear:{y:[0,2.3]}}},
    attack:{duration:.44,events:releaseSound,tracks:{
      // 離陸時は主輪と前輪を機体の中央へたたみ、着地の直前に下ろす。
      mainGear:{angle:[0,-.26,-.53,-.17,0],y:[-1.8,-10,-21,-5,0]},
      noseGear:{angle:[0,.27,.51,.16,0],y:[2.3,-11,-22,-6,0]},
      wingNear:{angle:[.61,-.55,-.21,.06,0]},
      propeller:{spin:[17,24,18,11,8]},base:{angle:[-.045,.13,.04,0],y:[0,-12,-6,0]}}},
  },234),
  professor: skyRig('professor',[246,225],[123,117],[['flame',123,174],['glasses',123,110,true]],{
    idle:{duration:1.55,tracks:{base:{y:[-2,-13,-2]},glasses:{y:[0,2,-1,1,0],angle:[-.03,.025,-.03]},
      flame:{scaleY:[.73,1,.65,.92,.71,1,.73],scaleX:[1,.89,1.03,.9,1],alpha:[.96,.78,1,.8,.96]}}},
    windup:{duration:.26,hold:true,tracks:{base:{x:[0,-2,2,-3,3,0],y:[0,9]},glasses:{y:[0,3]},flame:{scaleY:[1,.55]}}},
    attack:{duration:.52,events:releaseSound,tracks:{base:{y:[9,-38,-44,-20,0]},glasses:{y:[3,5,-3,0]},
      flame:{scaleY:[.55,1.95,1.7,1.2,1],scaleX:[1,1.16,1]}}},
  },267),
};

// 桟橋の仲間たち。ヒレや水かきの位置は画像の左上から等倍で指定。
function seaRig(id,canvas,pivot,parts,clips,hudHeight) {
  return {canvas,pivot,hudHeight,
    parts:parts.map(([role,x,y,front=false,parent='base'])=>({role,hinge:[x,y],tex:'foe-'+id+'-'+role,front,parent})),
    clips:{
      damage:{duration:.24,tracks:{base:{angle:[0,-.11,.06,0],scaleX:[1,.92,1]}}},
      guard:{duration:.4,tracks:{base:{scaleY:[1,.83,1]}}},
      victory:{duration:.84,loop:true,tracks:{base:{y:[0,-10,0,0,0]}}},
      defeat:{duration:.38,hold:true,tracks:{base:{angle:[0,-.14,.24],scaleY:[1,1.12,.55]}}},
      ...clips,
    }};
}
const seaStrike = at => [{at,event:'attackSound'}];
const turtleHide = {
  head:{x:[0,-52],y:[0,5],scaleX:[1,.4],scaleY:[1,.48]},
  fin:{y:[0,-21],scaleX:[1,.26],scaleY:[1,.34]},
  rear:{x:[0,32],y:[0,-18],scaleX:[1,.35],scaleY:[1,.3]},
  base:{y:[0,21]},
};
const FOE_TYPES = Object.freeze({
  bluecrab:{
    kind:'foe',name:'カニすけ',element:'fire',subject:'math',sizeClass:'中',skillGrade:3,
    level:7,hp:100,power:10,gold:35,exp:35,interval:1100,
    battlePlan:{cycle:['sea-pinch','charge','sea-pinch','sea-rest']},
    texBase:'foe-bluecrab-base',attackSound:'sea-pinch',
    rig:seaRig('bluecrab',[214,132],[101,95],[
      ['feetL',74,91],['feetR',130,91],['small',61,68],['big',133,67],
    ],{
      idle:{duration:1.6,tracks:{small:{angle:[0,.32,0,0,0]},big:{angle:[0,0,0,-.21,0],scaleY:[1,1,1,.8,1]}}},
      move:{duration:.45,tracks:{base:{x:[-3,3,-3]},feetL:{angle:[-.12,.17,-.12],y:[0,-6,0]},feetR:{angle:[.12,-.17,.12],y:[-6,0,-6]},big:{angle:[-.08,.08,-.08]},small:{angle:[0,.2,0]}}},
      windup:{duration:.26,hold:true,tracks:{big:{angle:[0,-.45],scaleY:[1,1.12]}}},
      attack:{duration:.4,events:seaStrike(.1),tracks:{big:{angle:[-.45,.59,.18,.48,0],scaleY:[1.12,.42,1,.5,1]},small:{angle:[0,.28,0]}}},
    },166),
  },
  scallop:{
    kind:'foe',name:'かいちゃん',element:'water',subject:'english',sizeClass:'小',skillGrade:3,
    level:7,hp:90,power:10,gold:32,exp:32,interval:1150,
    battlePlan:{cycle:['sea-jet','guard','sea-jet','sea-rest']},
    texBase:'foe-scallop-base',attackSound:'sea-pearl',
    rig:seaRig('scallop',[172,145],[86,145],[['lid',33,120,true]],{
      idle:{duration:1.9,tracks:{lid:{angle:[-1.04,-.92,-1.04,-.95,-1.04],scaleY:.61}}},
      move:{duration:.68,tracks:{base:{y:[0,-11,-16,-11,0]},lid:{angle:[-.09,-.94,-1.08,-.92,-.09],scaleY:.61}}},
      guard:{duration:.85,tracks:{lid:{angle:[0,1.04,1.04,1.04,0],scaleY:[1,1.26,1.26,1.26,1]}}},
      windup:{duration:.26,hold:true,tracks:{lid:{angle:[0,.91]}}},
      attack:{duration:.42,events:seaStrike(.11),tracks:{lid:{angle:[.91,-.14,.05,0]},base:{x:[0,-9,0]}}},
    },169),
  },
  piergull:{
    kind:'foe',name:'カモメくん',element:'grass',subject:'japanese',sizeClass:'中',skillGrade:4,
    level:8,hp:110,power:11,gold:38,exp:38,interval:1170,
    battlePlan:{cycle:['sea-peck','guard','sea-peck','sea-rest']},texBase:'foe-piergull-base',
    rig:seaRig('piergull',[182,156],[84,119],[
      ['footL',67,117],['footR',100,117],['wing',89,84,true],['head',111,78,true],
    ],{
      idle:{duration:3.8,tracks:{head:{angle:[0,.05,0,-.56,-.37,-.57,0,.04,0],x:[0,0,-8,0,0]},wing:{angle:[0,0,.19,0,0]}}},
      move:{duration:.6,tracks:{head:{x:[-4,4,-4,4,-4],angle:[-.06,.1,-.06,.1,-.06]},footL:{angle:[-.32,0,.32,0,-.32],y:[0,-6,1,0,0]},footR:{angle:[.32,0,-.32,0,.32],y:[1,0,0,-6,1]},wing:{angle:[0,.09,0]}}},
      windup:{duration:.26,hold:true,tracks:{head:{angle:[0,-.25]},wing:{angle:[0,.65]}}},
      attack:{duration:.41,tracks:{head:{angle:[-.25,.84,.45,0],x:[0,12,6,0]},wing:{angle:[.65,1.23,.36,0]},base:{angle:[0,.12,0]}}},
    },173),
  },
  seaturtle:{
    kind:'foe',name:'りゅうぐうのかめ',element:'grass',subject:'japanese',sizeClass:'大',boss:true,guardOffset:45,skillGrade:4,
    level:10,hp:220,power:13,gold:160,exp:120,interval:1550,
    battlePlan:{cycle:['sea-kelp','sea-wave','sea-heat','sea-heal']},texBase:'foe-seaturtle-base',attackSound:'sea-shell',
    rig:seaRig('seaturtle',[304,224],[124,112],[['head',205,158],['rear',56,182],['fin',184,173,true]],{
      idle:{duration:2.3,tracks:{head:{angle:[-.04,.07,-.04]},fin:{angle:[0,.14,0]},rear:{angle:[.14,0,.14]}}},
      windup:{duration:.29,hold:true,tracks:turtleHide},
      damage:{duration:.3,tracks:{head:{x:[0,-27,0]},base:{angle:[0,-.05,0]}}},
      attack:{duration:.55,events:seaStrike(.09),tracks:{
        base:{x:[0,8,40,30,0],angle:[0,0,Math.PI*2,Math.PI*2],y:[21,-26,-32,-27,0]},
        head:{x:[-52,-52,-52,-40,0],scaleX:[.4,.32,.32,.33,1],scaleY:[.48,.48,.48,.48,1]},
        fin:{y:[-21,-20,-18,-10,0],scaleX:[.26,.25,.25,.6,1],scaleY:[.34,.34,.34,.55,1]},
        rear:{x:[32,32,32,25,0],y:[-18,-18,-18,-5,0],scaleX:[.35,.35,.35,.5,1],scaleY:[.3,.3,.3,.5,1]},
      }},
    },229),
  },
  deepguard:{
    kind:'foe',name:'もぐりんたいちょう',element:'water',subject:'english',sizeClass:'大',boss:true,guardOffset:45,skillGrade:4,
    level:10,hp:220,power:13,gold:160,exp:120,interval:1620,
    battlePlan:{cycle:['sea-pressure','sea-whirl','sea-steam','sea-heal']},texBase:'foe-deepguard-base',attackSound:'sea-auger',
    rig:seaRig('deepguard',[312,244],[128,244],[
      ['bootL',99,182],['bootR',165,182],['glove',69,134,true],['drillArm',164,138,true],
    ],{
      // 接合部を含む一本の腕。構えで引き、突き出す瞬間だけ小刻みに振動させる。
      idle:{duration:2,tracks:{base:{scaleY:[1,.978,1]},glove:{angle:[-.11,.09,-.11]},
        drillArm:{angle:[.43,.36,.43]}}},
      windup:{duration:.3,hold:true,tracks:{drillArm:{x:[0,-12],angle:[0,-.55]}}},
      attack:{duration:.52,events:seaStrike(.045),tracks:{base:{angle:[0,.08,0]},
        drillArm:{x:[-12,18,16,0],angle:[-.55,-.49,-.43,-.5,-.44,-.48,-.37,-.16,0]},
        glove:{angle:[0,.5,0]}}},
    },260),
  },
  shizuku: {
    kind: 'foe', name: 'しずくちゃん', element: 'water', subject: 'english', sizeClass: '小',
    battlePlan: { cycle: ['rain-drop', 'guard', 'charge', 'sky-rest'] }, skillGrade: 3,
    level: 7, hp: 90, power: 10, gold: 32, exp: 32, interval: 1150,
    texBase: 'foe-shizuku-base', attackSound: 'sky-drop',
    rig: skyRigs.shizuku,
  },
  hinata: {
    kind: 'foe', name: 'たいようくん', element: 'fire', subject: 'math', sizeClass: '中',
    battlePlan: { cycle: ['sunbeam', 'charge', 'sunbeam', 'sky-rest'] }, skillGrade: 3,
    level: 7, hp: 100, power: 10, gold: 35, exp: 35, interval: 1080,
    texBase: 'foe-hinata-face', rig: skyRigs.hinata,
  },
  kazaguruma: {
    kind: 'foe', name: 'かざぐるまくん', element: 'grass', subject: 'japanese', sizeClass: '中',
    battlePlan: { cycle: ['sky-gust', 'guard', 'sky-gust', 'sky-rest'] }, skillGrade: 4,
    level: 8, hp: 110, power: 11, gold: 38, exp: 38, interval: 1190,
    texBase: 'foe-kazaguruma-stick', rig: skyRigs.kazaguruma,
  },
  captain: {
    kind: 'foe', name: 'プロペラたいちょう', element: 'grass', subject: 'japanese',
    sizeClass: '大', boss: true, guardOffset: 45, skillGrade: 4,
    battlePlan: { cycle: ['sky-gust', 'sky-shower', 'sky-heat', 'sky-refuel'] },
    level: 10, hp: 220, power: 13, gold: 160, exp: 120, interval: 1550,
    texBase: 'foe-captain-fuselage', attackSound: 'sky-propeller', rig: skyRigs.captain,
  },
  professor: {
    kind: 'foe', name: 'ロケットはかせ', element: 'fire', subject: 'math',
    sizeClass: '大', boss: true, guardOffset: 45, skillGrade: 4,
    battlePlan: { cycle: ['sky-ignition', 'sky-gust', 'sky-cool', 'sky-refuel'] },
    level: 10, hp: 220, power: 13, gold: 160, exp: 120, interval: 1600,
    texBase: 'foe-professor-hull', attackSound: 'sky-liftoff', rig: skyRigs.professor,
  },
  cone: {
    kind: 'foe', name: 'コーンくん', element: 'fire', subject: 'math', sizeClass: '小',
    battlePlan: { cycle: ['cone-dash', 'charge', 'guard', 'town-rest'] }, skillGrade: 3,
    level: 5, hp: 70, power: 8, gold: 22, exp: 22, interval: 1050,
    texBase: 'foe-cone-base',
    rig: townRig('cone', [136,120], 'tilt', -.48, .31, 1.58, 3,
      { armL: [41.5,70], armR: [96,66.5], legL: [57.5,96], legR: [80,96] }),
  },
  umbrella: {
    kind: 'foe', name: 'かさちゃん', element: 'water', subject: 'english', sizeClass: '中',
    battlePlan: { cycle: ['rain-drop', 'guard', 'charge', 'town-rest'] }, skillGrade: 3,
    level: 6, hp: 80, power: 9, gold: 25, exp: 25, interval: 1150,
    texBase: 'foe-umbrella-base', attackSound: 'town-umbrella',
    rig: townRig('umbrella', [180,150], 'open', -.7, .14, 1.34, 3,
      { armL: [92,102], armR: [91.5,102], legL: [77,126], legR: [92,125], canopy: [92,92] }),
  },
  bin: {
    kind: 'foe', name: 'ごみばこくん', element: 'grass', subject: 'japanese', sizeClass: '中',
    battlePlan: { cycle: ['green-spin', 'charge', 'green-spin', 'town-rest', 'guard'] }, skillGrade: 3,
    level: 6, hp: 90, power: 9, gold: 28, exp: 28, interval: 1280,
    texBase: 'foe-bin-base', attackSound: 'town-lid',
    rig: townRig('bin', [150,150], 'lid', -.66, .26, 1.2, 3,
      { armL: [37,83.5], armR: [113.5,81.5], legL: [59.5,123.5], legR: [89,123.5], lid: [30,37] }),
  },
  whistle: {
    ...OFFICER, element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['patrol-wind', 'patrol-fire', 'patrol-wave', 'patrol-rest'] },
    texBase: 'foe-whistle-base', attackSound: 'town-whistle',
    rig: townRig('whistle', [246,225], 'whistle', -1.59, .14, .84, 3, officerHinges),
  },
  flag: {
    ...OFFICER, element: 'water', subject: 'english',
    battlePlan: { cycle: ['patrol-wave', 'patrol-wind', 'patrol-fire', 'patrol-rest'] },
    texBase: 'foe-flag-base', attackSound: 'town-flag',
    rig: townRig('flag', [246,225], 'flag', .88, .14, .84, 3, officerHinges),
  },
  stapler: {
    sparks: [70, 17],
    kind: 'foe', name: 'ホチくん', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 7, exp: 6, interval: 1100,
    sizeClass: '小', texBase: 'foe-stapler-base', texArm: 'foe-stapler-arm',
    rig: Object.freeze({ canvas: [180, 87], hinge: [9.8, 68.0], clickRad: 0.09 }),
  },
  triangle: {
    suffix: '-2',
    kind: 'foe', name: 'さんかくじくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 1,
    level: 2, hp: 40, power: 5, gold: 12, exp: 11, interval: 1300,
    sizeClass: '中', texBase: 'foe-triangle-base', texArm: 'foe-triangle-arm',
    rig: Object.freeze({ canvas: [158, 150], hinge: [79, 100], clickRad: 0.07 }),
  },
  scotch: {
    suffix: '-2',
    kind: 'foe', name: 'テープくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 1,
    level: 1, hp: 30, power: 4, gold: 9, exp: 8, interval: 1000,
    sizeClass: '小', texBase: 'foe-scotch-base', texArm: 'foe-scotch-arm',
    rig: Object.freeze({ canvas: [224, 120], hinge: [106, 45], clickRad: 0.06 }),
  },
  magnet: {
    kind: 'foe', name: 'じしゃくおう', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['magnet-fire', 'magnet-water', 'magnet-grass', 'magnet-renew'] }, skillGrade: 1,
    level: 3, hp: 100, power: 7, gold: 40, exp: 30, interval: 1600,
    sizeClass: '大', boss: true, guardOffset: 45,
    // この原画だけは左向き。フィールドの向きには影響させない。
    battleFacesLeft: true,
    texBase: 'foe-magnet-base', texArm: 'foe-magnet-arm',
    rig: Object.freeze({ canvas: [211, 225], hinge: [105.5, 123.8], clickRad: 0.05 }),
  },
  drawing: {
    revision: 170,
    kind: 'foe', name: 'えのこ', element: 'grass', subject: 'japanese',
    battlePlan: { cycle: ['leaf-strike', 'charge', 'guard', 'leaf-renew'] }, skillGrade: 2,
    level: 3, hp: 45, power: 6, gold: 14, exp: 14, interval: 1100,
    sizeClass: '小', texBase: 'foe-drawing-base',
    rig: Object.freeze({ canvas: [119, 120], clickRad: -0.74, stride: 0.32, pace: 1.45, lift: 3, parts: Object.freeze([
      { role: 'armL', tex: 'foe-drawing-armL', hinge: [23.5, 55] },
      { role: 'armR', tex: 'foe-drawing-armR', hinge: [96.5, 54] },
      { role: 'legL', tex: 'foe-drawing-legL', hinge: [48, 98.5] },
      { role: 'legR', tex: 'foe-drawing-legR', hinge: [74.5, 98.5] },
    ]) }),
  },
  textbook: {
    revision: 170,
    kind: 'foe', name: 'きょうかしょくん', element: 'water', subject: 'english',
    battlePlan: { cycle: ['water-shot', 'charge', 'guard', 'water-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '中', texBase: 'foe-textbook-base',
    rig: Object.freeze({ canvas: [233, 150], clickRad: -0.92, stride: 0.23, pace: 1.15, lift: 3.5, parts: Object.freeze([
      { role: 'armL', tex: 'foe-textbook-armL', hinge: [36, 81] },
      { role: 'armR', tex: 'foe-textbook-armR', hinge: [199.5, 75] },
      { role: 'legL', tex: 'foe-textbook-legL', hinge: [98.5, 117] },
      { role: 'legR', tex: 'foe-textbook-legR', hinge: [138, 119] },
    ]) }),
  },
  eraser: {
    revision: 170,
    kind: 'foe', name: 'こくばんけしくん', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['ember-strike', 'charge', 'guard', 'ember-renew'] }, skillGrade: 2,
    level: 4, hp: 60, power: 7, gold: 18, exp: 18, interval: 1200,
    sizeClass: '中', texBase: 'foe-eraser-base',
    rig: Object.freeze({ canvas: [116, 150], clickRad: -0.98, stride: 0.38, pace: 1.8, lift: 2.4, parts: Object.freeze([
      { role: 'armL', tex: 'foe-eraser-armL', hinge: [17.5, 80] },
      { role: 'armR', tex: 'foe-eraser-armR', hinge: [95.5, 79.5] },
      { role: 'legL', tex: 'foe-eraser-legL', hinge: [39, 134.5] },
      { role: 'legR', tex: 'foe-eraser-legR', hinge: [71, 134.5] },
    ]) }),
  },
  teacher: {
    revision: 170,
    kind: 'foe', name: 'せんせい', element: 'fire', subject: 'math',
    battlePlan: { cycle: ['teacher-fire', 'teacher-water', 'teacher-grass', 'teacher-renew'] }, skillGrade: 2,
    level: 6, hp: 140, power: 9, gold: 80, exp: 60, interval: 1500,
    sizeClass: '大', boss: true, guardOffset: 45,
    texBase: 'foe-teacher-base',
    rig: Object.freeze({ canvas: [180, 225], clickRad: 0.68, stride: 0.15, pace: 0.9, lift: 4, parts: Object.freeze([
      { role: 'armL', tex: 'foe-teacher-armL', hinge: [54.5, 95] },
      { role: 'armR', tex: 'foe-teacher-armR', hinge: [136, 91.5] },
      { role: 'legL', tex: 'foe-teacher-legL', hinge: [73.5, 171] },
      { role: 'legR', tex: 'foe-teacher-legR', hinge: [116, 171] },
    ]) }),
  },
});

// 行動順は各モンスターの battlePlan.cycle で設定する。
const ENEMY_SKILLS = Object.freeze({
  'sea-pinch':{name:'はさみチョッキン',style:'math',element:'fire',subject:'math'},
  'sea-jet':{name:'しおふき',style:'english',element:'water',subject:'english'},
  'sea-peck':{name:'くちばしつつき',style:'japanese',element:'grass',subject:'japanese'},
  'sea-rest':{name:'ひなたぼっこ',heal:10},
  'sea-kelp':{name:'こんぶのムチ',style:'japanese',element:'grass',subject:'japanese',extra:2},
  'sea-wave':{name:'おおしお',style:'english',element:'water',subject:'english',extra:2},
  'sea-heat':{name:'ねっすい',style:'math',element:'fire',subject:'math',extra:2},
  'sea-pressure':{name:'すいあつほう',style:'english',element:'water',subject:'english',extra:2},
  'sea-whirl':{name:'まきがいスピン',style:'japanese',element:'grass',subject:'japanese',extra:2},
  'sea-steam':{name:'じょうきふんしゃ',style:'math',element:'fire',subject:'math',extra:2},
  'sea-heal':{name:'しおさいのうた',heal:28},
  'sky-rest': { name: 'くものベッド', heal: 10 },
  'sunbeam': { name: 'ぽかぽかひざし', style: 'math', element: 'fire', subject: 'math' },
  'sky-gust': { name: 'とっぷう', style: 'japanese', element: 'grass', subject: 'japanese' },
  'sky-shower': { name: 'にわかあめ', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'sky-heat': { name: 'ねっぷう', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'sky-ignition': { name: 'てんか！', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'sky-cool': { name: 'れいきゃくすい', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'sky-refuel': { name: 'エネルギーほきゅう', heal: 28 },
  'cone-dash': { name: 'あつあつダッシュ', style: 'math', element: 'fire', subject: 'math' },
  'rain-drop': { name: 'あめのしずく', style: 'english', element: 'water', subject: 'english' },
  'green-spin': { name: 'このはぐるぐる', style: 'japanese', element: 'grass', subject: 'japanese' },
  'town-rest': { name: 'ひとやすみ', heal: 8 },
  'patrol-wind': { name: 'かぜのあいず', style: 'japanese', element: 'grass', subject: 'japanese', extra: 2 },
  'patrol-fire': { name: 'あかしんごう', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'patrol-wave': { name: 'なみのあいず', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'patrol-rest': { name: 'こうばんで ひといき', heal: 26 },
  'water-shot': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english' },
  'water-renew': { name: 'わきみず', heal: 6 },
  'ember-strike': { name: 'ひのたま', style: 'math', element: 'fire', subject: 'math' },
  'ember-renew': { name: 'たきび', heal: 6 },
  'leaf-strike': { name: 'はなびら', style: 'japanese', element: 'grass', subject: 'japanese' },
  'leaf-renew': { name: 'もりのしずく', heal: 6 },
  'charge': { name: 'ちからを ためる', chargeAction: true },
  'guard': { name: 'まもる', guardAction: true },
  'magnet-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 1 },
  'magnet-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 1 },
  'magnet-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 1 },
  'magnet-renew': { name: 'じりょくかいふく', heal: 20 },
  'teacher-fire': { name: 'かえん', style: 'math', element: 'fire', subject: 'math', extra: 2 },
  'teacher-water': { name: 'みずでっぽう', style: 'english', element: 'water', subject: 'english', extra: 2 },
  'teacher-grass': { name: 'はっぱカッター', style: 'japanese', element: 'grass', subject: 'japanese', extra: 2 },
  'teacher-renew': { name: 'きゅうけい', heal: 24 },
});

const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/dist-L1uFC9UP.js","assets/BinaryModule-DMhzYB6c-DxausGoR.js","assets/binary-FNZ0GRwN.js"])))=>i.map(i=>d[i]);
(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n).catch(()=>{})}})();var e=`modulepreload`,t={},n={},r=function(e,t,n){if(t in e)return e[t];let r=n();if(!r){e[t]=void 0;return}let i=r.then(()=>{e[t]=void 0},n=>{throw delete e[t],n});return e[t]=i,i},i=function(i,a,o){let s=Promise.resolve();if(a&&a.length>0){let i,c=document.querySelector(`meta[property=csp-nonce]`),l=c?.nonce||c?.getAttribute(`nonce`);s=function(e){return Promise.all(e.map(e=>Promise.resolve(e).then(e=>({status:`fulfilled`,value:e}),e=>({status:`rejected`,reason:e}))))}(a.map(a=>{var s;a=function(e){return`/muse-web-apps/english-practice/release/`+e}(a,o);let c=(s=a,import.meta.resolve?new URL(import.meta.resolve(s)):new URL(s,import.meta.url)),u=c.pathname.endsWith(`.css`);return r(t,c.href,()=>{if(i===void 0){i={all:new Set,styles:new Set};let e=document.getElementsByTagName(`link`);for(let t=e.length-1;t>=0;t--){let n=e[t];i.all.add(n.href),n.rel===`stylesheet`&&i.styles.add(n.href)}}let t=u?i.styles:i.all,r=u?n[c.href]:void 0;if(!r&&t.has(c.href))return;let a=document.createElement(`link`);if(a.rel=u?`stylesheet`:e,u||(a.as=`script`),a.crossOrigin=``,a.href=c.href,l&&a.setAttribute(`nonce`,l),r&&delete n[c.href],r?.isConnected?r.replaceWith(a):document.head.appendChild(a),u)return new Promise((e,t)=>{let r=i=>{a.removeEventListener(`load`,r),a.removeEventListener(`error`,r),i.type===`error`?(n[c.href]=a,t(Error(`Unable to preload CSS for ${c}`))):e(i)};a.addEventListener(`load`,r),a.addEventListener(`error`,r)})})}).filter(e=>e!==void 0))}function c(e){let t=new Event(`vite:preloadError`,{cancelable:!0});if(t.payload=e,window.dispatchEvent(t),!t.defaultPrevented)throw e}return s.then(e=>{for(let t of e||[])t.status===`rejected`&&c(t.reason);return i().catch(c)})},a=(e,t,n)=>i(e,t,n).then(e=>e?.()),o=`What did you eat yesterday?
How did you get to work today?
What do you usually do on weekends?
How are you feeling today?
What time did you wake up?
Where did you go last weekend?
What do you like to drink in the morning?
Who did you talk to today?
What are you going to do tomorrow?
How was your day?
What's your favorite season and why?
What do you do when it rains?
How often do you cook at home?
What was the last movie you watched?
Where would you like to travel next?
What kind of music do you listen to?
What did you buy recently?
How do you relax after work?
What do you usually have for lunch?
What sports do you enjoy?
What's the weather like today?
How do you spend your evenings?
What made you smile today?
What would you like to learn?
How long does it take you to get ready?
What do you like about your neighborhood?
What did you do before breakfast?
Who do you usually eat dinner with?
What's your favorite place to visit?
Why are you studying English?`.split(`
`),s=document.querySelector(`textarea`),c=document.querySelector(`section`),l=document.querySelector(`#check`),u=document.querySelector(`#next`),d=0;function f(){document.querySelector(`small`).textContent=d+1+` / `+o.length,document.querySelector(`progress`).value=d+1,document.querySelector(`h1`).textContent=o[d],s.value=c.textContent=``,u.textContent=d===o.length-1?`最初に戻る`:`次の質問 →`}f(),u.onclick=()=>{d=(d+1)%o.length,f()},s.oninput=()=>{c.textContent=``};async function p(e){let{env:t,AutoTokenizer:n,AutoModelForSequenceClassification:r}=await i(async()=>{let{env:e,AutoTokenizer:t,AutoModelForSequenceClassification:n}=await import(`./transformers.web-CcqMtoXq.js`);return{env:e,AutoTokenizer:t,AutoModelForSequenceClassification:n}},[]);t.allowLocalModels=!1,t.backends.onnx.wasm.numThreads=1;let a=`Xenova/ms-marco-`+e+`-v2`,o=await n.from_pretrained(a),s=await r.from_pretrained(a,{dtype:`q8`,device:`wasm`});return async(e,t)=>{let n=await s(o(e,{text_pair:t})),r=Number(n.logits.data[0]);if(!Number.isFinite(r))throw Error(`スコアを取得できません`);return r}}async function m(){let{LocalLinter:e}=await i(async()=>{let{LocalLinter:e}=await import(`./dist-L1uFC9UP.js`);return{LocalLinter:e}},__vite__mapDeps([0,1])),{binary:t}=await i(async()=>{let{binary:e}=await import(`./binary-FNZ0GRwN.js`);return{binary:e}},__vite__mapDeps([2,1]));return new e({binary:t})}var h,g=new Map,_=e=>Math.round(performance.now()-e)+` ms`;l.onclick=async()=>{let e=s.value.trim();if(!/[a-z]/i.test(e)){c.textContent=`英語で回答を入力してください。`;return}l.disabled=u.disabled=s.readOnly=!0;let t=[],n=[],r;try{for(let r of[`TinyBERT-L-2`,`MiniLM-L-6`]){c.textContent=[...t,r+` を準備中…`].join(`
`);try{let i=performance.now(),a=g.has(r),s=g.get(r)??await p(r);g.set(r,s);let c=a?``:` ・ 初期化 `+_(i),l=performance.now(),u=await s(o[d],e);n.push(u),t.push(r+`　`+u.toFixed(2)+`
推論 `+_(l)+c)}catch(e){t.push(r+` 読み込み・推論エラー: `+String(e).slice(0,180))}}c.textContent=[...t,`文法チェック中…`].join(`
`);try{h??=await m();let n=await h.lint(e);r=n.length,t.push(`Harper ・ 指摘 `+r+` 件`,...n.map(e=>`・`+e.message()))}catch(e){h=void 0,t.push(`文法チェック失敗: `+String(e).slice(0,160))}c.textContent=[n.length!==2||r===void 0?`判定保留 ・ 再試行してください`:r?`表現を確認しよう`:n.every(e=>e>=0)?`OK（暫定）`:n.every(e=>e<0)?`質問との関連が弱いかも`:`判定が分かれました`,...t,`関連度の生スコアを表示。両方が 0 以上で指摘なしの場合に仮の OK とします。`].join(`

`)}finally{l.disabled=u.disabled=s.readOnly=!1}};export{a as t};
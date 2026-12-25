(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n).catch(()=>{})}})();var e=`What did you eat yesterday?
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
`),t=[[`I had rice yesterday.`,`yes`],[`I played soccer yesterday.`,`no`],[`I will eat rice tomorrow.`,`no`],[`I didn't eat anything.`,`yes`],[`I had a sandwich.`,`yes`],[`I had rice.`,`yes`],[`I had a sandwich yesterday.`,`yes`],[`Just pizza.`,`yes`],[`I eat rice yesterday.`,`no`],[`I ate pizza yesterday.`,`yes`]],n=e=>document.querySelector(e),r=n(`section`),i=n(`#status`),a=n(`#time`),o=n(`#results`),s=document.querySelector(`textarea`),c,l=0,u=0;function d(){r.replaceChildren(),a.textContent=i.textContent=``}function f(){d(),s.value=``,n(`small`).textContent=l+1+` / `+e.length,document.querySelector(`progress`).value=l+1,n(`h1`).textContent=e[l],n(`#next`).textContent=l===e.length-1?`Restart`:`Next →`}function p(e,t){let n=document.createElement(e);return n.textContent=t,r.append(n),n}function m(e,t){let n=e=>e.match(/[a-zA-Z'’]+|\s+|./gu)??[],r=n(e),i=n(t),a=Array.from({length:r.length+1},()=>new Uint16Array(i.length+1));for(let e=r.length-1;e>=0;e--)for(let t=i.length-1;t>=0;t--)a[e][t]=r[e]===i[t]?1+a[e+1][t+1]:Math.max(a[e+1][t],a[e][t+1]);p(`b`,`Your answer`);let o=p(`p`,``);p(`b`,`Suggested answer`);let s=p(`p`,``),c=0,l=0;for(;c<r.length||l<i.length;){if(r[c]===i[l]){o.append(r[c++]),s.append(i[l++]);continue}let e=l===i.length||c<r.length&&a[c+1][l]>=a[c][l+1],t=document.createElement(`mark`);t.textContent=e?r[c++]:i[l++],e?o.append(t):s.append(t)}}function h(e){s.readOnly=e,document.querySelectorAll(`button`).forEach(t=>t.disabled=e)}function g(e){c?.terminate(),c=void 0,i.textContent=[`Check failed · Please retry`,`Transformers.js 4.3.2 · SmolLM2-135M · Q8 · WASM`,`Last event: `+i.textContent,e].join(`
`),h(!1)}function _(n){let r=s.value.trim();if(!n&&!/[a-z]/i.test(r)){i.textContent=`Type an English answer first.`;return}d(),h(!0),n&&(o.textContent=``),i.textContent=c?`Checking…`:`Preparing SmolLM2…`;let f=0,_=0,v=0,y=!1;try{c??=new Worker(new URL(`/muse-web-apps/english-practice/release/assets/engine-D5x-vskF.js`,``+import.meta.url),{type:`module`}),c.onerror=e=>g([e.message||`Worker stopped`,e.filename,e.lineno].filter(Boolean).join(`:`)),c.onmessageerror=()=>g(`Worker message could not be read.`),c.onmessage=({data:e})=>{if(e.error)return g(e.error);if(e.status&&(i.textContent=e.status),e.init!==void 0&&(u=e.init),e.verdict){y=e.verdict===`yes`;let r=y?`Correct`:e.verdict===`no`?`Incorrect`:`Not sure`;if(n){let n=t[f++][1];v+=e.ms,n===e.verdict&&_++,o.textContent+=e.answer+`
Expected `+n+` · Got `+e.verdict+` · `+e.ms+` ms

`,a.textContent=_+` / `+f+` matched · Average `+Math.round(v/f)+` ms · Setup `+u+` ms`}else p(`h2`,r),a.textContent=`Check `+e.ms+` ms · Setup `+u+` ms`,e.verdict===`unknown`&&p(`p`,`No clear verdict. Try rephrasing.`)}if(e.feedback!==void 0){let t=e.feedback.replace(/\*\*/g,``).match(/^Sentence:\s*(.+?)\s+Why:\s*([\s\S]+)/i);t?(y?(p(`b`,`Another way to say it`),p(`p`,t[1])):m(r,t[1]),p(`b`,`Why`),p(`p`,t[2])):p(`p`,e.feedback||`No explanation available.`),a.textContent+=` · Feedback `+e.delay+` ms`}e.done&&(h(!1),i.textContent=n?`Test complete.`:``)},c.postMessage({question:e[n?0:l],answers:n?t.map(e=>e[0]):[r],test:n})}catch(e){g(String(e))}}f(),s.oninput=d,n(`#next`).onclick=()=>{l=(l+1)%e.length,f()},n(`#check`).onclick=()=>_(!1),n(`#test`).onclick=()=>_(!0);
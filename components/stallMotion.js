/* What moves in the website's two drawings (components/Stall.tsx, components/stallArt.ts): the owner's own tested script
   (30 Dec 2026), copied as given but for three things: the stall waits unseen (opacity), not hidden, so the keyboard reaches its links, it can stay on its first good (turns), and it comes back to the good the visitor picked (aria-pressed). Each starts once, when its drawing is on screen, and stands still with "reduce motion".
   Its types are in stallMotion.d.ts. */
/* eslint-disable */

/* root: the element with class "bst-goods". turns: each good takes its turn by itself; without it the stall stays on the first until the
   visitor picks another. Returns { replay, stop }. Call stop() when the section leaves the page. */
export function startStall(root,turns=true) {
  const $=(s,r)=>r.querySelector(s),$$=(s,r)=>[...r.querySelectorAll(s)];
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches,OUT='cubic-bezier(.22,.8,.25,1)',IO='cubic-bezier(.65,0,.25,1)';
  const go=(el,frames,duration,o={})=>el.animate(frames,{duration,easing:OUT,fill:'backwards',...o});
  const from=(el,x,y)=>{el.style.transformOrigin=`${x}px ${y}px`;return el};
  /* what each thing does when its turn comes, in the order of the goods */
  let cloth=0;
const ACT=[
  g=>{const t=from($('.bst-turn',g),-25,0),c=$$('.bst-cloth',g);
      go(t,[{transform:'scaleX(1)'},{transform:'scaleX(0)'}],190,{easing:'ease-in'}).onfinish=()=>{cloth=(cloth+1)%3;c.forEach((e,i)=>e.setAttribute('visibility',i===cloth?'visible':'hidden'));
      go(t,[{transform:'scaleX(0)'},{transform:'scaleX(1.06)',offset:.7},{transform:'scaleX(1)'}],340)};
      go(from($('.bst-shirt',g),-23,-117),[0,0,6,-5,3,-1,0].map(d=>({transform:`rotate(${d}deg)`})),1900,{easing:'ease-in-out'});
      go(from($('.bst-dress',g),24,-117),[0,-7,6,-4,3,-1,0].map(d=>({transform:`rotate(${d}deg)`})),1900,{easing:'ease-in-out',delay:120})},
  g=>{go(from($('.bst-bulb',g),45,-52),[{transform:'scale(1)'},{transform:'scale(.68,.86)',offset:.14},{transform:'scale(1)',offset:.4},{transform:'scale(1)',offset:.5},{transform:'scale(.68,.86)',offset:.64},{transform:'scale(1)'}],1100);
      $$('.bst-mist',g).forEach((m,i)=>go(from(m,-19,-82),[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(.8)',offset:.28},{opacity:1,transform:'scale(1)',offset:.5},{opacity:0,transform:'translate(-7px,-5px) scale(1.18)'}],1250,{delay:90+i*560}))},
  g=>{go(from($('.bst-chain',g),0,-94),[0,9,-7,5,-3,1,0].map(d=>({transform:`rotate(${d}deg)`})),1700,{easing:'ease-in-out'});
      go($('.bst-glint',g),[{transform:'none'},{transform:'translateX(108px)'}],850,{delay:250,iterations:2,easing:'ease-in-out'});
      $$('.bst-shine path',g).forEach((e,i)=>go(from(e,i?-22:24,i?-32:-54),[{opacity:0,transform:'scale(0) rotate(-40deg)'},{opacity:1,transform:'scale(1.1)',offset:.4},{opacity:0,transform:'scale(0) rotate(50deg)'}],850,{delay:450+i*420}))},
  g=>{go(from($('.bst-bar',g),34,0),[{transform:'scaleX(0)'},{transform:'scaleX(1)',offset:.45},{transform:'scaleX(1)'}],2000);
      go(from($('.bst-play',g),0,-44),[{opacity:1},{opacity:0,transform:'scale(.6)',offset:.42},{opacity:0,transform:'scale(.6)',offset:.9},{opacity:1}],2000);
      go(from($('.bst-done',g),0,-42),[{opacity:0,transform:'scale(.4)'},{opacity:0,transform:'scale(.4)',offset:.42},{opacity:1,transform:'scale(1.12)',offset:.52},{opacity:1,transform:'none',offset:.6},{opacity:1,offset:.88},{opacity:0}],2000);
      go($('.bst-file',g),[{transform:'none'},{transform:'translateY(18px)',offset:.2},{transform:'translateY(18px)',offset:.45},{transform:'translateY(-22px)',offset:.62},{transform:'none'}],2000)},
  g=>{go(from($('.bst-wear',g),0,0),[0,-5,5,-5,5,-3,0].map(d=>({transform:`rotate(${d}deg)`})),1900,{easing:'ease-in-out'});
      $$('.bst-eq rect',g).forEach((e,i)=>go(from(e,0,-47),[{transform:'scaleY(1)'},{transform:`scaleY(${i%2?.35:1.7})`},{transform:'scaleY(1)'}],300+i*45,{iterations:6-(i>1),easing:'ease-in-out'}));
      $$('.bst-waves path',g).forEach((e,i)=>go(e,[{opacity:0},{opacity:1},{opacity:0}],620,{delay:i*160,iterations:3}))},
  g=>{const P=[[-79,-18],[-65,-7],[-48,-3],[-32,-7],[-19,-18],[-5,-31]].map(([x,y])=>`translate(${x}px,${y}px)`); /* the tip follows the line */
      go($('.bst-tip',g),[{transform:'none'},{transform:'translateY(20px)',offset:.2},{transform:'translateY(20px)',offset:.5},{transform:'none',offset:.72},{transform:'none'}],2500,{easing:'ease-in-out'});
      go(from($('.bst-cream',g),-28,0),[{transform:'none'},{transform:'scale(.9,1.05)',offset:.14},{transform:'none',offset:.28},{transform:'none'}],2500,{easing:'ease-in-out'});
      go($('.bst-pen',g),[{transform:'none',easing:'ease-in-out'},...P.map((t,i)=>({transform:t,offset:.2+i*.07})),{transform:P[5],offset:.62,easing:'ease-in-out'},{transform:'none',offset:.8},{transform:'none'}],2500,{easing:'linear'});
      go($('.bst-kohl',g),[{opacity:1,strokeDashoffset:100},{opacity:1,strokeDashoffset:100,offset:.2},{opacity:1,strokeDashoffset:0,offset:.55},{opacity:1,strokeDashoffset:0,offset:.88},{opacity:0,strokeDashoffset:0}],2500,{easing:'linear'})},
  g=>{go(from($('.bst-pillow',g),-17,-36),[{transform:'none',easing:'cubic-bezier(.2,.7,.4,1)'},{transform:'translate(16px,-52px) rotate(170deg)',offset:.36,easing:'cubic-bezier(.6,0,.8,.4)'},{transform:'translate(33px,0) rotate(360deg)',offset:.66,easing:'ease-out'},{transform:'translate(33px,-9px) rotate(366deg)',offset:.76,easing:'ease-in'},{transform:'translate(33px,0) rotate(360deg)',offset:.86},{transform:'translate(33px,0) rotate(360deg)'}],1500,{easing:'linear'}).onfinish=()=>go($('.bst-pillow',g),[{transform:'translateX(33px)'},{transform:'none'}],600);
      go(from($('.bst-seat',g),0,-14),[{transform:'none'},{transform:'none',offset:.62},{transform:'scaleY(.9)',offset:.7},{transform:'scaleY(1.03)',offset:.82},{transform:'none'}],1500,{easing:'ease-in-out'})}
];

  /* the word stretches, the goods land, then each takes its turn */
  const goods=$$('.bst-drop',root),tabs=$$('.bst-item',root),words=$('.bst-goods__line',root),walk=$('.bst-goods__walk',root);
  const text=tabs.map(t=>$('.bst-sr',t)?.textContent.trim()||''),N=ACT.length,ROUNDS=2,off=new AbortController(),on={signal:off.signal};
  let now=-1,turn,ready=false,seen=false,over=false,touched=false,run=0,left=0;
  function show(i,act=true){
    now=i;tabs.forEach((t,n)=>t.classList.toggle('bst-is-on',n===i));words.textContent=text[i];
    if(still)return;
    go(words,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],320);
    if(act){goods[i].getAnimations({subtree:true}).forEach(a=>a.cancel());ACT[i](goods[i])}
  }
  const picked=()=>tabs.findIndex(t=>t.getAttribute('aria-pressed')==='true');
  function next(wait=2700){
    clearTimeout(turn);if(still||!turns||left<=0)return;
    turn=setTimeout(()=>{if(seen&&ready&&!over&&!document.hidden){left--;show((now+1)%N);follow()}next()},wait);
  }
  function follow(){ /* small screens: walk along the stall with the goods, until the visitor swipes */
    if(touched||walk.scrollWidth<=walk.clientWidth+1)return;
    /* the first and the last good stand beside the word's two ends: show those ends */
    if(!now||now===N-1){const end=walk.scrollWidth-walk.clientWidth;walk.scrollTo({left:now?(getComputedStyle(root).direction==='ltr'?end:-end):0,behavior:'smooth'});return}
    const r=tabs[now].getBoundingClientRect(),w=walk.getBoundingClientRect();walk.scrollBy({left:r.left+r.width/2-w.left-w.width/2,behavior:'smooth'});
  }
  function open(){
    const me=++run;clearTimeout(turn);ready=false;now=-1;left=N*ROUNDS-1;words.textContent='';tabs.forEach(t=>t.classList.remove('bst-is-on'));
    if(still){ready=true;show(Math.max(0,picked()),false);return}
    const line=$('.bst-stall__line',root),W=+line.getAttribute('width'),ltr=getComputedStyle(root).direction==='ltr',x=+line.getAttribute('x')+(ltr?0:W),SPAN=W-50,word={delay:350,easing:IO};
    go($('.bst-stall__end',root),[{transform:`translateX(${ltr?-SPAN:SPAN}px)`},{transform:'none'}],1150,word);
    go(from(line,x,0),[{transform:`scaleX(${(W-SPAN)/W})`},{transform:'none'}],1150,word);
    goods.forEach((g,i)=>{
      const delay=900+i*120,fall='cubic-bezier(.5,0,.9,.6)';from(g,0,0);
      go(g,[{opacity:0,transform:'translateY(-120px)',easing:fall},{opacity:1,offset:.2,easing:fall},{transform:'none',offset:.52,easing:'ease-out'},{transform:'scale(1.09,.88)',offset:.64,easing:'ease-in-out'},{transform:'translateY(-7px) scale(.98,1.03)',offset:.82,easing:'ease-in-out'},{opacity:1,transform:'none'}],760,{delay,easing:'linear'});
      go(tabs[i].firstElementChild,[{opacity:0},{opacity:1}],400,{delay:delay+420});
    });
    setTimeout(()=>{if(me===run){ready=true;show(Math.max(0,picked()));follow();next()}},2700);
  }
  tabs.forEach((t,i)=>{
    const mine=()=>{if(ready&&now!==i){show(i);next(4200)}};
    t.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')mine()},on);
    t.addEventListener('focus',()=>{if(t.matches(':focus-visible'))mine()},on);
    t.addEventListener('click',()=>{if(ready){show(i);next(4200)}},on);
  });
  walk.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')over=true},on);
  walk.addEventListener('pointerleave',()=>{over=false;const p=picked();if(ready&&p>=0&&p!==now)show(p,false)},on);
  walk.addEventListener('pointerdown',()=>touched=true,on);
  walk.addEventListener('wheel',e=>{if(e.deltaX)touched=true},{...on,passive:true});

  /* start once, when the stall is really on screen */
  if(!still)walk.style.opacity='0';
  const first=new IntersectionObserver(e=>{if(e[0].isIntersecting){first.disconnect();walk.style.opacity='';open()}},{threshold:.35});first.observe(walk);
  const watch=new IntersectionObserver(e=>seen=e[0].isIntersecting,{threshold:.2});watch.observe(walk);
  return{replay:open,stop(){run++;clearTimeout(turn);off.abort();first.disconnect();watch.disconnect();walk.style.opacity='';root.getAnimations({subtree:true}).forEach(a=>a.cancel())}};
}

/* One word opens: it is whole at first, then the part with "data-from" goes on to its place and the line comes out after it; the
   sentence comes last. "data-from": how far back a part starts, or how much of the line is there at first.
   root: the title, class "bst-mabsut". Returns { replay, stop }. Call stop() when the section leaves the page. */
export function startWord(root) {
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches,t={delay:900,duration:1100,easing:'cubic-bezier(.65,0,.25,1)',fill:'backwards'};
  const svg=root.querySelector('svg'),clear=()=>svg.getAnimations({subtree:true}).forEach(a=>a.cancel());
  function play(){
    if(still)return;
    const line=svg.querySelector('.bst-word__line'),rtl=getComputedStyle(root).direction==='rtl';
    line.style.transformOrigin=`${+line.getAttribute('x')+(rtl?+line.getAttribute('width'):0)}px 0`;
    line.animate([{transform:`scaleX(${line.dataset.from})`},{transform:'none'}],t);
    svg.querySelectorAll('.bst-word__end').forEach(e=>e.animate([{transform:`translateX(${e.dataset.from}px)`},{transform:'none'}],t));
    svg.querySelectorAll('.bst-word__say').forEach(e=>e.animate([{opacity:0},{opacity:1}],{delay:t.delay+t.duration-80,duration:460,easing:'ease-out',fill:'backwards'}));
  }
  /* start once, when the word is really on screen */
  if(!still)root.style.opacity='0';
  const first=new IntersectionObserver(e=>{if(e[0].isIntersecting){first.disconnect();root.style.opacity='';play()}},{threshold:.35});first.observe(root);
  return{replay(){clear();play()},stop(){first.disconnect();root.style.opacity='';clear()}};
}

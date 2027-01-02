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
    const r=tabs[now].getBoundingClientRect(),w=walk.getBoundingClientRect();walk.scrollBy({left:r.left+r.width/2-w.left-w.width/2,behavior:'smooth'});
  }
  function open(){
    const me=++run;clearTimeout(turn);ready=false;now=-1;left=N*ROUNDS-1;words.textContent='';tabs.forEach(t=>t.classList.remove('bst-is-on'));
    if(still){ready=true;show(Math.max(0,picked()),false);return}
    const line=$('.bst-stall__line',root),W=+line.getAttribute('width'),x=+line.getAttribute('x')+W,SPAN=W-50,word={delay:350,easing:IO};
    go($('.bst-stall__end',root),[{transform:`translateX(${SPAN}px)`},{transform:'none'}],1150,word);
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

/* root: the element with class "bst-mabsut". Returns { replay, stop }. Call stop() when the section leaves the page. */
export function startMabsut(root) {
  const still=matchMedia('(prefers-reduced-motion:reduce)').matches,OUT='cubic-bezier(.22,.8,.25,1)',IO='cubic-bezier(.65,0,.25,1)';
  const svg=root.querySelector('svg'),E=id=>root.querySelector(`[data-l="${id}"]`),M={adv:{M:0.535,B2:0.364,S:1.008,W:0.573,T2:0.836,B1:0.356,T1:0.897,H:0.535},mr:0.475,zr:2.398,w1:6.839,w2:6.304},A=M.adv;let at={};
  function layout(){
    const w=root.clientWidth-2*parseFloat(getComputedStyle(root).paddingRight),phone=w<700,s=phone?w/4.35:w/6.05,b1=s*.76,b2=b1+s*1.13,R=w;
    const p={},set=(id,x,y,k=s/1000)=>{p[id]=[x,y];E(id).setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(5)})`)};
    const m=R-M.mr*s,b=m-A.B2*s,q=b-A.S*s,t=-.02*s,v=t+A.T2*s,k1=v+A.W*s;
    set('M',m,b2);set('B2',b,b2);set('B1',b,b2);set('S',q,b2);set('W',v,b2);set('T2',t,b2);set('T1',t,b2);set('H',t-A.H*s,b2);set('Z',R-M.zr*s,b1);
    const K=E('K');K.setAttribute('x',k1-1);K.setAttribute('width',q-k1+1);K.setAttribute('y',b2-.106*s);K.setAttribute('height',.106*s);
    const f=phone?w/ (M.w1+M.w2+.35)*.98:(q-k1-s*.34)/(M.w1+M.w2+.32),y=phone?b2+s*.72:b2-.106*s-f*.52,r0=phone?R:q-s*.1;
    set('P1',r0,y,f/100);set('P2',r0-(M.w1+.32)*f,y,f/100);
    const h=phone?y+f*.5:b2+s*.26;svg.setAttribute('viewBox',`0 0 ${w} ${h.toFixed(1)}`);
    at={s,shift:q-1.25*s-A.T1*s-t,x1:q,len:q-k1,len0:1.25*s+.034*s,lenF:q-t-A.T1*s+.034*s};
  }
  function morph(){
    if(still)return;
    const {s,shift,x1,len,len0,lenF}=at,HOLD=1100,D=1150,END=HOLD+D,u=1000/s,sx=n=>`scaleX(${n/len})`;
    /* the inner path moves, so the attribute that places the letter stays */
    const a=(id,f,delay,duration,easing=IO)=>E(id).firstElementChild.animate(f,{delay,duration,easing,fill:'both'});
    const slide=[{transform:`translateX(${shift*u}px)`},{transform:'none'}];
    /* 1. the logo's word: ب س ــ ط ة. The ط pulls the line out, the ة lets go, the م arrives */
    a('T1',slide,HOLD,D);a('T1',[{opacity:1},{opacity:0}],END-20,140,'linear');
    a('H',slide,HOLD,D);a('H',[{opacity:1},{opacity:0}],HOLD+40,260,'linear');
    a('M',[{transform:'translateX(420px)',opacity:0},{opacity:1,offset:.5},{transform:'none',opacity:1}],HOLD,760,OUT);
    a('B1',[{opacity:1},{opacity:0}],HOLD+300,180,'linear');a('B2',[{opacity:0},{opacity:1}],HOLD+240,180,'linear');
    /* 2. the و rises where the line meets the ط, and the ط stands alone */
    a('T2',[{opacity:0},{opacity:1}],END-60,120,'linear');
    a('W',[{opacity:0,transform:'translateY(300px)'},{opacity:1,offset:.35},{opacity:1,transform:'none'}],END-60,520,'cubic-bezier(.3,1.4,.5,1)');
    const K=E('K');K.style.transformOrigin=`${x1}px 0`;
    K.animate([{transform:sx(len0)},{transform:sx(lenF)}],{delay:HOLD,duration:D,easing:IO,fill:'backwards'});
    K.animate([{transform:sx(lenF)},{transform:'none'}],{delay:END,duration:170,easing:'ease-out'});
    /* 3. the rest of the sentence */
    [...E('Z').children].reverse().forEach((e,i)=>e.animate([{opacity:0},{opacity:1}],{duration:300,delay:END+260+i*80,fill:'backwards'}));
    ['P1','P2'].forEach((id,i)=>a(id,[{opacity:0},{opacity:1}],END+850+i*380,460,'ease-out'));
  }
  const clear=()=>svg.getAnimations({subtree:true}).forEach(a=>a.cancel());
  layout();let w=root.clientWidth;
  const size=new ResizeObserver(()=>{if(root.clientWidth!==w){w=root.clientWidth;clear();layout()}});size.observe(root);
  /* start once, when the word is really on screen */
  if(!still)svg.style.visibility='hidden';
  const first=new IntersectionObserver(e=>{if(e[0].isIntersecting){first.disconnect();svg.style.visibility='';morph()}},{threshold:.35});first.observe(svg);
  return{replay(){clear();morph()},stop(){first.disconnect();size.disconnect();svg.style.visibility='';clear()}};
}

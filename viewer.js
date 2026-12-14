
'use strict';
const $=s=>document.querySelector(s);
const library=$('#library'), list=$('#list'), filter=$('aside select'), query=$('input');
const template=$('#video').cloneNode(false);
const clock=t=>[...(t>=3600?[Math.floor(t/3600)]:[]),String(Math.floor(t/60)%60).padStart(2,'0'),String(t%60).padStart(2,'0')].join(':');
const date=r=>new Date(r.date+'T00:00:00Z').toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'});
let recordings=[],current,chapters,active,ready=false,hold=0,frame;
const watch=t=>`https://www.youtube.com/watch?v=${current.youtubeId}&t=${t}s`;
const embed=t=>`https://www.youtube.com/embed/${current.youtubeId}?enablejsapi=1&playsinline=1&rel=0&start=${t}&origin=${encodeURIComponent(location.origin)}`;
function valid(r){
  const text=s=>typeof s==='string'&&s.trim();
  return r && text(r.title) && typeof r.youtubeId==='string' && /^[A-Za-z0-9_-]{11}$/.test(r.youtubeId)
    && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(r.date)) && new Date(r.date).toISOString().startsWith(r.date)
    && Number.isSafeInteger(r.duration) && Array.isArray(r.chapters) && r.chapters.length
    && r.chapters.every((c,i,a)=>c && Number.isSafeInteger(c.start) && c.start>=0 && c.start<r.duration && (!i||c.start>a[i-1].start) && text(c.title)&&text(c.summary)&&text(c.section));
}
function problem(msg){$('#problem').hidden=false;$('#problem').textContent=msg}
function render(){
  list.replaceChildren();let last='',n=0;
  const needle=query.value.trim().toLowerCase();
  chapters.forEach(({start,title,summary,section},i)=>{
    if(filter.value && section!==filter.value || ![title,section,summary,clock(start)].join(' ').toLowerCase().includes(needle))return;
    if(section!==last){const h=document.createElement('h4');h.textContent=last=section;list.append(h)}
    const a=document.createElement('a');a.className='topic';a.dataset.i=i;a.href=address(start);a.target='_blank';a.rel='noopener';
    a.innerHTML='<time></time><div><b></b><span></span></div>';
    a.querySelector('time').textContent=clock(start);a.querySelector('b').textContent=title;a.querySelector('span').textContent=summary;
    a.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();jump(i)};
    const row=document.createElement('div');row.className='entry';
    const share=document.createElement('button');share.className='share';share.textContent='Share ↗';
    share.setAttribute('aria-label','Share '+title+' at '+clock(start));share.onclick=()=>showShare(i);
    row.append(a,share);list.append(row);n++;
  });
  $('#count').textContent=n+(n===1?' topic':' topics');
  if(!n)list.textContent='No matches. Clear the search or choose another section.';
  mark(active);
}
function mark(i){
  active=i;const c=chapters[i];
  $('#stamp').textContent=clock(c.start)+'  /  '+c.section;$('h3').textContent=c.title;$('#desc').textContent=c.summary;
  $('#external').href=watch(c.start);$('#prev').disabled=!i;$('#next').disabled=i===chapters.length-1;
  list.querySelectorAll('a').forEach(a=>a.setAttribute('aria-current',String(+a.dataset.i===i)));
}
function address(start=chapters[active].start){
  const chapter=chapters.find(c=>c.start===start);
  const url=new URL(chapter?.path||current.path,document.baseURI);
  if(!chapter)url.searchParams.set('t',start);return url.href;
}
function showShare(i){
  const c=chapters[i],link=address(c.start);
  const local=/^(localhost$|.*\.localhost$|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[::1\]|.*\.local$)/i.test(location.hostname);
  $('#shareTitle').textContent=c.title;
  $('#shareTime').textContent=current.title+' · '+date(current)+' · '+clock(c.start);
  $('#link').value=link;$('#result').textContent='';$('#localNote').hidden=!local;
  $('#facebook').hidden=local;
  if(local)$('#facebook').removeAttribute('href');
  else $('#facebook').href='https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(link);
  $('#sharing').showModal();
}
$('#close').onclick=()=>$('#sharing').close();
$('#link').onclick=e=>e.target.select();
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#link').value);$('#result').textContent='Link copied.'}
  catch{$('#link').select();$('#result').textContent='Copy the selected link using your browser’s Copy command.'}
};
const lines=$('#lines'),follow=$('#follow');
let cues=[],selected=-1,position=0,following=true,requestId=0;
function setFollow(on){
  following=on;follow.setAttribute('aria-pressed',String(on));follow.textContent=on?'Following video':'Resume following';
  if(on)syncText(position,true);
}
function syncText(t,force=false){
  position=t;if(!cues.length)return;
  let lo=0,hi=cues.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].start<=t)lo=mid+1;else hi=mid}
  const i=Math.max(0,lo-1);if(i===selected&&!force)return;
  lines.children[selected]?.classList.remove('playing');selected=i;
  const row=lines.children[i];row.classList.add('playing');
  if(following)lines.scrollTop=row.offsetTop-(lines.clientHeight-row.offsetHeight)/2;
}
follow.onclick=()=>setFollow(!following);
for(const event of ['wheel','touchmove','pointerdown','keydown'])lines.addEventListener(event,()=>{if(following)setFollow(false)},{passive:true});
async function loadText(id,t){
  const request=++requestId;cues=[];selected=-1;position=t;setFollow(true);follow.disabled=true;
  lines.textContent='Loading transcript…';
  try{
    const response=await fetch('transcripts/'+id+'.json');if(!response.ok)throw Error();
    const data=await response.json();if(request!==requestId)return;
    if(!Array.isArray(data)||!data.length||!data.every((c,i)=>Number.isFinite(c.start)&&c.start>=0&&(!i||c.start>=data[i-1].start)&&typeof c.text==='string'))throw Error();
    const frag=document.createDocumentFragment();
    for(const c of data){
      const row=document.createElement('div'),btn=document.createElement('button');row.className='cue';row.dataset.t=c.start;
      btn.textContent=clock(Math.floor(c.start));btn.setAttribute('aria-label','Play from '+btn.textContent);
      btn.onclick=()=>jump(Math.max(0,chapters.findLastIndex(x=>x.start<=c.start)),c.start);
      row.append(btn,document.createTextNode(c.text));frag.append(row);
    }
    lines.replaceChildren(frag);cues=data;follow.disabled=false;syncText(position,true);
  }catch{if(request===requestId)lines.textContent='No transcript available for this recording.'}
}
function jump(i,t=chapters[i].start){
  mark(i);position=t;setFollow(true);history.replaceState(null,'',address(t));hold=Date.now()+1500;
  if(!ready){frame.src=embed(t)+'&autoplay=1';return}
  if(player.getPlayerState()===-1)player.loadVideoById({videoId:current.youtubeId,startSeconds:t});
  else{player.seekTo(t,true);player.playVideo()}
}
function warn(){ $('#notice').textContent='If playback is unavailable, use YouTube ↗ to open the selected topic.' }
function attach(){
  if(!frame||!window.YT?.Player||window.player)return;
  const target=frame;
  window.player=new YT.Player(target,{events:{
    onReady:()=>{if(target===frame)ready=true},
    onError:()=>{if(target===frame){ready=false;warn()}},
    onAutoplayBlocked:()=>{if(target===frame)$('#notice').textContent='Press play to start this topic.'},
    onStateChange:e=>{if(target===frame&&e.data===1)$('#notice').textContent=''}
  }});
}
function openVideo(r,t){
  current=r;chapters=r.chapters;library.value=r.youtubeId;
  active=Math.max(0,chapters.findLastIndex(c=>c.start<=t));
  document.title=r.title+' | '+date(r)+' · CivicRecord';$('h1').textContent=r.title;
  $('header small').textContent=r.county+' County / '+r.jurisdiction+' / Indiana';$('header time').dateTime=r.date;$('header time').textContent=date(r)+' · '+clock(r.duration);
  $('#full').href=watch(0);$('#notice').textContent='';query.value='';
  filter.replaceChildren(new Option('All sections',''));
  for(const g of new Set(chapters.map(c=>c.section)))filter.add(new Option(g,g));
  ready=false;hold=0;frame=template.cloneNode(false);frame.title=document.title;
  window.player?.destroy();window.player=null;$('#video')?.remove();
  const start=Number.isFinite(t)&&t>=chapters[0].start&&t<r.duration?t:chapters[active].start;
  frame.src=embed(Math.floor(start));$('article').prepend(frame);$('main').hidden=false;
  $('article').scrollTop=0;loadText(r.youtubeId,start);
  render();attach();window.scrollTo(0,0);
  if(active>0){
    const top=list.querySelector('[aria-current=true]').getBoundingClientRect().top;
    const offset=matchMedia('(max-width:870px)').matches?$('article').offsetHeight:$('.find').offsetHeight;
    window.scrollTo(0,Math.max(0,top-offset-12));
  }
}
function route(){
  const path=location.pathname.slice(new URL(document.baseURI).pathname.length);
  const match=recordings.find(x=>path.startsWith(x.path));
  const topic=match?.chapters.find(x=>x.path===path);
  const id=new URLSearchParams(location.search).get('video')||match?.youtubeId||document.body.dataset.video;
  const r=recordings.find(x=>x.youtubeId===id);
  if(id&&!r)problem('Recording not found. Showing the first available recording.');
  openVideo(r||recordings[0],id&&!r?0:Number(new URLSearchParams(location.search).get('t')??topic?.start??location.hash.slice(1)));
}
async function init(){
  if(location.protocol==='file:'){location.replace('http://127.0.0.1:8765/'+location.search+location.hash);return}
  const response=await fetch('./videos.json',{cache:'no-cache'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const data=await response.json();const seen=new Set();
  for(const r of data){
    if(!valid(r)||seen.has(r.youtubeId)){problem('Skipped an invalid or duplicate entry in videos.json.');continue}
    seen.add(r.youtubeId);recordings.push(r);library.add(new Option(date(r)+' — '+r.title,r.youtubeId));
  }
  if(!recordings.length)throw Error('No valid recordings');
  library.disabled=false;library.onchange=()=>{location.assign(new URL(recordings.find(x=>x.youtubeId===library.value).path,document.baseURI))};
  query.oninput=filter.onchange=render;$('#prev').onclick=()=>jump(active-1);$('#next').onclick=()=>jump(active+1);
  window.onpopstate=route;route();
  window.onYouTubeIframeAPIReady=attach;
  const api=document.createElement('script');api.src='https://www.youtube.com/iframe_api';api.onerror=warn;document.head.append(api);
  setInterval(()=>{
    if(!ready||Date.now()<hold||![1,2].includes(player.getPlayerState()))return;
    const t=player.getCurrentTime(),i=chapters.findLastIndex(c=>c.start<=t);
    syncText(t);if(i>=0&&active!==i)mark(i);
  },300);
}
init().catch(e=>{$('h1').textContent='Recordings unavailable';problem('Check videos.json and reload. '+e.message)});

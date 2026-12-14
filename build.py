"""Build only local static assets; do not publish."""
from pathlib import Path
from datetime import date
from html import escape as esc
from PIL import Image, ImageDraw, ImageFont
import json, re, shutil, tempfile, os

root=Path(__file__).resolve().parent
read=lambda file:json.loads((root/file).read_text(encoding='utf8'))
cfg=read('agent.json')
base=cfg['baseUrl']
records=read(cfg['catalog'])
paths=set(); ids=set(); transcripts={}

def require(ok,message):
    if not ok: raise ValueError(message)

def slug(s):return re.sub('[^a-z0-9]+','-',s.lower()).strip('-')
def claim(path):
    require(re.fullmatch(r'(?:[a-z0-9]+(?:-[a-z0-9]+)*/)+',path) and path not in paths,path)
    paths.add(path)

def validate(r):
    require(all(r.get(k) for k in cfg['meetingFields']), 'Missing fields: '+str(r.get('title')))
    vid=r['youtubeId'];require(re.fullmatch('[a-zA-Z0-9_-]{11}',vid) and vid not in ids,vid);ids.add(vid)
    require(r['jurisdiction'] in cfg['jurisdictions'] and type(r['duration'])==int and r['duration']>0,vid)
    require(date.fromisoformat(r['date']).isoformat()==r['date'],vid)
    require(r['jurisdiction']!='county' or r['place']==r['county'],vid)
    prefix=cfg['pathPattern'].format(**{k:slug(r[k]) for k in ['county','place','jurisdiction','body','date']})[:-1]
    require(re.fullmatch(re.escape(prefix)+r'(?:-[a-z0-9-]+)?/',r['path']),prefix)
    claim(r['path']);t=-1
    for c in r['chapters']:
        require(all(k in c and (k=='start' or isinstance(c[k],str) and c[k].strip()) for k in cfg['chapterFields']),vid)
        require(type(c['start'])==int and t<c['start']<r['duration'],vid);t=c['start']
        claim(c['path']);require(c['path'].startswith(r['path']) and c['path'][len(r['path']):].count('/')==1,c['path'])
    file=cfg['transcripts'].format(youtubeId=vid)
    if not (root/file).exists():
        require(r.get('transcriptUnavailable'),file);return
    cues=read(file);require(cues,file);prev=0
    for cue in cues:
        require(prev<=cue['start']<r['duration'] and cue['text'].strip() and cue['duration']>=0,file);prev=cue['start']
    transcripts[vid]=file

def clock(t):return (str(t//3600)+':' if t>=3600 else '')+f'{t//60%60:02}:{t%60:02}'
def listing(r):
    x={k:r[k] for k in ['youtubeId','title','summary','date','path','county','place','body','jurisdiction']}
    where=f"{r['county']} County"+({'city':f"  /  City of {r['place']}",'township':f"  /  {r['place']} Township",'county':''}[r['jurisdiction']])
    return dict(x,displayDate=date.fromisoformat(r['date']).strftime('%b %d, %Y'),location=where,runtime=clock(r['duration']),topicCount=len(r['chapters']),transcript=r['youtubeId'] in transcripts)

def card(x):
    return ('<a class="card" href="{path}"><time>{displayDate}</time><div><small>{location}</small><h3>{title}</h3><p>{summary}</p><span>{runtime} · {topicCount} topics</span></div><strong>↗</strong></a>').format(**{k:esc(str(v)) for k,v in x.items()})

def preview(file,title,subtitle,stamp):
    image=Image.new('RGB',(1200,630),'#112e39');d=ImageDraw.Draw(image)
    def font(size,serif=False):return ImageFont.truetype('DejaVuSerif.ttf' if serif else 'DejaVuSans-Bold.ttf',size)
    d.rectangle((0,0,20,630),fill='#68d8bd');d.text((76,52),'CivicRecord',font=font(44,True),fill='#8ce4c9')
    d.text((1120,64),'INDIANA   /   PUBLIC MEETINGS',font=font(21),anchor='ra',fill='#f6c777')
    for size in range(67,24,-2):
        f=font(size,True);lines=['']
        for word in title.split():
            phrase=(lines[-1]+' '+word).strip()
            if f.getlength(phrase)>1030:lines.append(word)
            else:lines[-1]=phrase
        if len(lines)<=3 and all(f.getlength(line)<=1030 for line in lines):break
    d.multiline_text((76,160),'\n'.join(lines),font=f,fill='#fffdf2',spacing=12)
    d.line((76,439,1120,439),fill='#618681',width=2)
    d.text((76,472),subtitle,font=font(26),fill='#f8f7f2');d.text((76,530),stamp,font=font(24),fill='#8ce4c9');image.save(file)

legal='<div class="legal" id="about">CivicRecord is independent and not affiliated with any government agency. AI-generated summaries and automatic transcripts may contain errors. Verify details against the original recording.</div>'
bar='<nav class="bar"><a class="brand" href="./">Civic<span>Record</span></a><a href="./">Indiana meetings →</a></nav>'

def generate(site):
    def write(name,data):
        f=site/name;f.parent.mkdir(parents=True,exist_ok=True)
        f.write_text(data if isinstance(data,str) else json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    def page(path,title,desc,body,subtitle,stamp,vid='',start=0):
        folder=site/path;folder.mkdir(exist_ok=True,parents=True)
        preview(folder/'share.png',title,subtitle,stamp)
        url=base+path;kind='viewer' if vid else 'home';up='../'*path.count('/') or './'
        full=esc(title+' | CivicRecord');copy=esc(desc)
        write(path+'index.html',f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base href="{up}"><script>const baseTag=document.querySelector('base');baseTag.href=baseTag.href</script>
<title>{full}</title><link rel="canonical" href="{url}"><meta name="description" content="{copy}">
<meta property="og:site_name" content="CivicRecord"><meta property="og:type" content="{'article' if vid else 'website'}"><meta property="og:title" content="{full}"><meta property="og:description" content="{copy}"><meta property="og:url" content="{url}">
<meta property="og:image" content="{url}share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{full}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{full}"><meta name="twitter:description" content="{copy}"><meta name="twitter:image" content="{url}share.png"><link rel="stylesheet" href="{kind}.css"></head>
<body data-video="{vid or records[0]['youtubeId']}" data-start="{start}">{bar}{body}{legal}</body></html>''')
    for name in ('viewer.js','viewer.css','home.css'):shutil.copyfile(root/name,site/name)
    write('.nojekyll','');write('videos.json',records)
    for file in transcripts.values():
        (site/file).parent.mkdir(exist_ok=True);shutil.copyfile(root/file,site/file)
    order=sorted(records,key=lambda r:r['date'],reverse=True)
    recent=[listing(r) for r in order[:cfg['recentLimit']]];write(cfg['recentFile'],recent)
    write('archive.json',[dict(listing(r),chapters=[dict(title=c['title'],path=c['path'],start=c['start']) for c in r['chapters']]) for r in order])
    home=(root/'home.html').read_text().replace('{{cards}}',''.join(map(card,recent)))
    page('','Indiana public meetings','Browse recorded county, township and city meetings by date, place or topic.',home,'County, township and city meetings','Watch recordings  /  Read transcripts  /  Share discussions')
    template=(root/'viewer.html').read_text()+'<script src="viewer.js"></script>'
    for r in records:
        info=listing(r);label=info['displayDate']+' · '+r['title']
        for x in [r]+r['chapters']:
            topic=x is not r;t=x.get('start',r['chapters'][0]['start']);title=x['title'] if topic else label
            desc=(label+' · '+clock(t)+' — ' if topic else '')+x['summary']
            body=template.replace('Loading recordings…',esc(r['title'])).replace('<main hidden>',f'<noscript><p>{esc(desc)}</p><a href="https://www.youtube.com/watch?v={r["youtubeId"]}&amp;t={t}s">Watch on YouTube</a></noscript><main hidden>')
            page(x['path'],title,desc,body,label if topic else info['location'],('Watch from '+clock(t) if topic else info['runtime']+'  /  '+str(info['topicCount'])+' topics'),r['youtubeId'],t)
    write('sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+base+p+'</loc></url>' for p in ['']+sorted(paths))+'</urlset>')

if __name__=='__main__':
    require(records and cfg['output']=='docs' and cfg['state']=='Indiana','Check configuration')
    for record in records:validate(record)
    out=root/'docs'
    require(not out.exists() or (out/'.civicrecord-build').is_file(),'Refusing to replace unexpected docs folder')
    with tempfile.TemporaryDirectory(dir=root) as work:
        stage=Path(work)/'new';stage.mkdir();generate(stage);(stage/'.civicrecord-build').touch()
        old=Path(work)/'old'
        if out.exists():out.rename(old)
        try:stage.rename(out)
        except BaseException:
            if old.exists():old.rename(out)
            raise
    print(f'Built {len(records)} meetings, {len(paths)-len(records)} topics in {out}')

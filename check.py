"""Offline checks against source records and generated pages."""
from pathlib import Path
import json,html,re
root=Path(__file__).resolve().parent
site=root/'docs'
read=lambda p:json.loads(p.read_text())
records=read(root/'videos.json')
recent=read(site/'recent.json')
assert [x['youtubeId'] for x in recent]==[x['youtubeId'] for x in sorted(records,key=lambda r:r['date'],reverse=True)[:20]]
paths=set()
for r in records:
    file=Path('transcripts')/(r['youtubeId']+'.json')
    if (root/file).exists():assert read(site/file)==read(root/file)
    else:assert r.get('transcriptUnavailable') and not (site/file).exists()
    for item in [r]+r['chapters']:
        path=item['path'];assert path not in paths;paths.add(path)
        page=(site/path/'index.html').read_text()
        assert 'https://civicrecord.org/'+path in page and html.escape(item['title']) in page
        assert 'property="og:description"' in page and 'viewer.js' in page
        image=re.search('property="og:image" content="https://civicrecord.org/([^\"]+)"',page)[1]
        assert (site/image).stat().st_size>3000
        if 'start' in item:assert f'data-start="{item["start"]}"' in page
print(len(records),'meetings,',len(paths)-len(records),'topic pages. All metadata, transcripts and images checked.')

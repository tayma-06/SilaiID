"""Download ten selected Commons images with attribution for LOCAL evaluation only."""
import hashlib
import html
import io
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[2]/'data'/'evaluation'
TITLES=[
 'Ladies kurta white.jpg','Ladies kurta green.jpg',"Black women's kurta (top).jpg",'Blue khadi kurta.jpg',
 'Handloom Cotton Kurta in Tea Dyed.jpg','Kurta Indian Dress for Woman.jpg','Kurta Indian Dress Women 2.jpg',
 'Woman wearing a beautiful red kurti.jpg','Indian woman wearing a kurti.jpg','Kurta - Mens.jpg']

def request(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SilaiID-local-evaluation/0.1'}),timeout=45)

if __name__=='__main__':
    ROOT.mkdir(parents=True,exist_ok=True);(ROOT/'images').mkdir(exist_ok=True)
    records=[]
    for index,title in enumerate(TITLES,1):
        identifier=f'commons-{index:02d}'
        query=urllib.parse.urlencode(dict(action='query',titles='File:'+title,prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=640,format='json'))
        with request('https://commons.wikimedia.org/w/api.php?'+query) as r:data=json.load(r)
        page=next(iter(data['query']['pages'].values()))
        if 'imageinfo' not in page:raise RuntimeError('Image unavailable: '+title)
        info=page['imageinfo'][0];metadata=info['extmetadata']
        license=metadata.get('LicenseShortName',{}).get('value','')
        if not license.startswith(('CC BY','CC0','Public domain')):raise RuntimeError('Unverified license: '+title)
        url=(info.get('thumburl') or info['url']).split('?')[0]
        path=ROOT/'images'/(identifier+'.jpg')
        if not path.exists():
            with request(url) as r:raw=r.read(15*1024*1024)
            with Image.open(io.BytesIO(raw)) as picture:
                picture=ImageOps.exif_transpose(picture).convert('RGB');picture.thumbnail((960,960));picture.save(path,quality=93)
        strip=lambda value:html.unescape(re.sub('<[^>]+>','',value))
        records.append(dict(id=identifier,file='images/'+path.name,title=title,source_page=info['descriptionurl'],source_url=url,
            author=strip(metadata.get('Artist',{}).get('value','Unknown; see source page')),license=license,
            license_url=metadata.get('LicenseUrl',{}).get('value','https://commons.wikimedia.org/wiki/'+urllib.parse.quote('File:'+title)),
            modification='Resized to <=960px, EXIF normalized, metadata stripped, JPEG recompressed for local inference.',
            sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        print(identifier,title,license,flush=True)
    (ROOT/'sources.json').write_text(json.dumps(records,indent=2,ensure_ascii=False),encoding='utf-8')
    print('Source manifest saved; labels must be assigned BEFORE running inference.')

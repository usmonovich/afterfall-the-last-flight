# Prints the Poly Haven catalogue (CC0) for nature models, ground textures and HDRIs.
import json,urllib.request
def get(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'afterfall-asset-fetch'}),timeout=60))
for t in ['models','textures','hdris']:
    data=get('https://api.polyhaven.com/assets?t='+t)
    for k,v in sorted(data.items()):
        c=','.join(v.get('categories',[]))
        tags=','.join(v.get('tags',[])[:8])
        print('CAT',t,k,'|',c,'|',tags)

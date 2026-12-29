# 把 src/ 組成單一檔案 public/index.html（內嵌 three.js 與用到的字型）
import re,glob,base64,io
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter,Options
from fontTools.merge import Merger
import tempfile,os
import subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('build',exist_ok=True)
subprocess.run(['npx','esbuild','three-entry.js','--bundle','--minify','--format=iife','--global-name=THREE','--legal-comments=inline','--log-level=error','--outfile=build/three.js'],check=True)
h=open('../src/index.html',encoding='utf-8').read();a=open('../src/app.js',encoding='utf-8').read();t=open('build/three.js',encoding='utf-8').read()
need={ord(c) for c in re.sub(r'/\*.*?\*/','',h+a,flags=re.S) if ord(c)>=32}
parts=[];got=set()
files=sorted(glob.glob('node_modules/@fontsource/huninn/files/*.woff2'),key=lambda f:'latin' not in f)
for f in files:
    F=TTFont(f);u=(set(F.getBestCmap())&need)-got
    if not u: continue
    got|=u;o=Options();o.layout_features=[];o.drop_tables+=['GSUB','GPOS','GDEF','vhea','vmtx','VORG'];o.hinting=False
    s=Subsetter(o);s.populate(unicodes=u);s.subset(F);F.flavor=None;p=f'build/s{len(parts)}.ttf';F.save(p);parts.append(p)
m=Merger().merge(parts);m.flavor='woff2';b=io.BytesIO();m.save(b)
print('missing',''.join(map(chr,sorted(need-got))),'font',len(b.getvalue()))
out=h.replace('__FONT__',base64.b64encode(b.getvalue()).decode()).replace('__THREE__',t.replace('</script','<\\/script')).replace('__APP__',a)
open('../public/index.html','w',encoding='utf-8').write(out);print(len(out))

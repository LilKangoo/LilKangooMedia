"""Reproduce the existing CMS build, then export only public site files."""
from pathlib import Path
import os, shutil, subprocess, sys
root=Path(__file__).resolve().parents[1]
out=root/'cloudflare/public'
if out.exists(): shutil.rmtree(out)
steps=['build_articles','build_service_pages','phase20_rebuild_sitemap','phase30_apply_theme',
       'build_share_pages','phase33_prepare_seo','phase33_seo_audit','phase35_adaptive_images',
       'phase36_portfolio_visibility']
if __name__=='__main__':
    env={k:v for k,v in os.environ.items() if not k.startswith(('SUPABASE_','STRIPE_','MO_','WA_'))}
    for step in steps:
        subprocess.run([sys.executable,'scripts/'+step+'.py'],cwd=root,env=env,check=True)
    public_dirs={'assets','articles','services','work','blog','share','images','fonts','icons','css','js','videos','portfolio','public','downloads','img','media','gallery','galleries','audio'}
    static={'.html','.css','.woff','.woff2','.ttf','.otf','.eot','.webmanifest','.ico','.jpg','.jpeg','.png','.gif','.webp','.avif','.svg','.mp4','.webm','.mov','.pdf','.mp3','.vtt','.m4v'}
    public_files={'ads.txt','robots.txt','lkm-config.js','articles-index.json','manifest.json','sw.js','service-worker.js','browserconfig.xml','site.webmanifest'}
    count=0
    for f in list(root.rglob('*')):
        r=f.relative_to(root)
        if any(s.startswith('.') for s in r.parts) or not f.is_file() or f.is_symlink(): continue
        if len(r.parts)>1:
            if r.parts[0] not in public_dirs or f.suffix.lower() not in static|{'.js','.mjs','.json','.xml','.txt','.wasm','.csv'}: continue
        elif f.name not in public_files and f.suffix.lower() not in static and not (f.name.startswith('sitemap') and f.suffix=='.xml'): continue
        if f.stat().st_size>25*1024*1024: raise ValueError(f'Asset exceeds 25 MiB: {r}')
        dest=out/r
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(f,dest)
        count+=1
    for item in ['index.html','lkm-config.js','admin.html','admin-marketing.html','assets/lkm-v3/office.mjs','sitemap.xml','robots.txt']:
        if not (out/item).is_file(): raise ValueError('Missing public asset: '+item)
    print('Public asset count:',count)

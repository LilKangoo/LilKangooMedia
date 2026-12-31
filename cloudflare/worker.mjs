// Retain public paths, OAuth callbacks and Stripe endpoint across the cutover.
import checkout from '../netlify/functions/checkout.mjs';
import availability from '../netlify/functions/availability.mjs';
import enquiry from '../netlify/functions/enquiry.mjs';
import payments from '../netlify/functions/payment-options.mjs';
import stripe from '../netlify/functions/stripe-webhook.mjs';
import catalog from '../netlify/functions/media-catalog.mjs';
import youtube from '../netlify/functions/youtube-channel-sync.mjs';
import articles from '../netlify/functions/publish-articles.mjs';
import marketing from '../netlify/functions/marketing.mjs';
import whatsapp from '../netlify/functions/marketing-wa.mjs';
import social from '../netlify/functions/social-return.mjs';
import clock from '../netlify/functions/marketing-clock.mjs';
import {handler as seo} from '../netlify/functions/seo-entry.js';
import {handler as sitemap} from '../netlify/functions/seo-sitemap.js';
import {handler as preview} from '../netlify/functions/link-preview.js';

const routes=new Map(Object.entries({
  checkout,availability,enquiry,'payment-options':payments,'stripe-webhook':stripe,
  'media-catalog':catalog,'youtube-channel-sync':youtube,'publish-articles':articles,
  marketing,'marketing-wa':whatsapp,'social-return':social
}));
const fail=(code=404)=>new Response(code===404?'Not found':'Unavailable',{status:code,headers:{'Cache-Control':'no-store'}});
const readOnly=req=>['GET','HEAD'].includes(req.method);
async function legacy(fn,request,params){
  if(!readOnly(request))return fail(405);
  const x=await fn({headers:{'user-agent':request.headers.get('user-agent')||''},queryStringParameters:params});
  return new Response(request.method==='HEAD'?null:x.body,{headers:x.headers,status:x.statusCode});
}
function serveFile(url,env,path){
  const u=new URL(url.origin);
  u.pathname=path;
  return env.ASSETS.fetch(new Request(u));
}
function image(url,env){
  const src=url.searchParams.get('url')||'';
  if(!src || src.includes('\\') || /%2e|%2f|%5c/i.test(src))return fail();
  let img;
  try { img=new URL(src,url.origin) }catch{return fail()}
  if(img.username||img.password||!/[.](jpe?g|png|avif|webp)$/i.test(img.pathname))return fail();
  if(img.origin===url.origin && /^\/assets\/(images|lkm-v3\/preview)\//.test(img.pathname))return serveFile(url,env,img.pathname);
  if(img.origin==='https://nvronzbkvwyyllbuidhw.supabase.co' && img.pathname.startsWith('/storage/v1/object/public/portfolio/')){
    return Response.redirect(img.origin+img.pathname,302);
  }
  return fail();
}
async function route(req,env,live){
  const url=new URL(req.url),path=url.pathname;
  if(!live && path==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n');
  if(!live && !readOnly(req))return fail(403);
  if(path==='/.netlify/images')return readOnly(req)?image(url,env):fail(405);
  if(path==='/sitemap-live.xml')return legacy(sitemap,req,{});
  const api=path.match(/^\/(?:api|\.netlify\/functions)\/([a-z-]+)\/?$/);
  if(api){
    const name=api[1];
    const fn=routes.get(name);
    if(!fn){
      const f=new Map([['link-preview',preview],['seo-entry',seo],['seo-sitemap',sitemap]]).get(name);
      return f?legacy(f,req,Object.fromEntries(url.searchParams)):fail();
    }
    if(!live && ![catalog,payments,availability].includes(fn))return fail(403);
    if(!live && fn===payments)return Response.json({enabled:false,mode:'off'});
    if(fn===availability && !env.SUPABASE_SERVICE_ROLE_KEY)return fail(503);
    const headers=new Headers(req.headers);
    const ip=headers.get('cf-connecting-ip')||'';
    headers.set('x-nf-client-connection-ip',ip);
    headers.set('x-forwarded-for',ip);
    return fn(new Request(req,{headers}));
  }
  if(!readOnly(req))return fail(405);
  const file=await serveFile(url,env,path.endsWith('/')?path+'index.html':path);
  if(file.status!==404)return file;
  if(!path.endsWith('/') && !path.includes('.')){
    for(const suffix of ['/index.html','.html']){
      const candidate=await serveFile(url,env,path+suffix);
      if(candidate.status===200)return suffix==='.html'?candidate:Response.redirect(url.origin+path+'/'+url.search,301);
    }
  }
  const link=path.match(/^\/share\/(service|gallery|story|article|page|social)\/([^/]+)\/?$/);
  if(link)return legacy(preview,req,{kind:link[1],slug:link[2]});
  const entry=path.match(/^\/(work|articles|services)\/([^/]+)\/?$/);
  if(entry)return legacy(seo,req,{kind:{work:'story',articles:'article',services:'service'}[entry[1]],slug:entry[2]});
  return file;
}
export default {
  async fetch(req,env){
    const url=new URL(req.url);
    const live=env.LKM_LIVE==='yes' && url.hostname==='lilkangoomedia.com';
    if(env.LKM_LIVE==='yes' && url.hostname==='www.lilkangoomedia.com')
      return Response.redirect('https://lilkangoomedia.com'+url.pathname+url.search,308);
    let response;
    try{response=await route(req,env,live)}catch{response=fail(502)}
    const headers=new Headers(response.headers);
    if(!live)headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
    if(/^\/(admin|client|proposal|api\/|\.netlify\/functions\/)/.test(url.pathname))headers.set('Cache-Control','private, no-store');
    return new Response(req.method==='HEAD'?null:response.body,{status:response.status,headers});
  },
  async scheduled(event,env){
    if(env.LKM_LIVE==='yes' && env.LKM_CRON==='yes')await clock();
  }
};

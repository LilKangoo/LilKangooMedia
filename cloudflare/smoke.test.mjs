import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
const ASSETS={fetch:async r=>{
  const path=new URL(r.url).pathname;
  return ['/index.html','/assets/images/a.jpg','/admin.html','/services/test/index.html'].includes(path)?new Response(path):new Response('missing',{status:404});
}};
const run=(path,method='GET',host='preview.workers.dev')=>worker.fetch(new Request('https://'+host+path,{method}),{ASSETS,LKM_LIVE:'yes'});
test('preview blocks writes, scheduled jobs and private APIs even with production flag',async()=>{
 for(const path of ['/api/stripe-webhook','/api/enquiry','/api/checkout','/.netlify/functions/marketing','/api/publish-articles']){
   assert.equal((await run(path,'POST')).status,403);
 }
 assert.equal((await run('/.netlify/functions/marketing')).status,403);
 assert.equal((await run('/api/payment-options')).headers.get('X-Robots-Tag').includes('noindex'),true);
 assert.equal((await run('/.netlify/functions/marketing-clock')).status,404);
 await worker.scheduled({},{LKM_LIVE:'yes'});
});
test('static HTML, SEO precedence and routing',async()=>{
 assert.equal(await (await run('/')).text(),'/index.html');
 assert.equal((await run('/admin.html')).status,200);
 assert.equal((await run('/services/test/')).status,200);
 assert.equal((await run('/services/test')).status,301);
 assert.equal((await run('/missing')).status,404);
 assert.equal((await run('/api/payment-options','GET','lilkangoomedia.com')).status,200);
 assert.equal((await run('/api/checkout','GET','lilkangoomedia.com')).status,405);
 const cb=await run('/.netlify/functions/social-return?code=test&state=state','GET','lilkangoomedia.com');
 assert.equal(cb.status,303);
 assert.ok(cb.headers.get('Location').startsWith('https://lilkangoomedia.com/admin-marketing.html#oauth='));
});
test('image paths remain restricted to originals and the public portfolio',async()=>{
 const img=url=>run('/.netlify/images?url='+encodeURIComponent(url));
 assert.equal((await img('/assets/images/a.jpg')).status,200);
 assert.equal((await img('https://example.com/a.jpg')).status,404);
 assert.equal((await img('https://nvronzbkvwyyllbuidhw.supabase.co/storage/v1/object/public/portfolio/a.jpg')).status,302);
 assert.equal((await img('/assets/images/../../admin.html')).status,404);
});

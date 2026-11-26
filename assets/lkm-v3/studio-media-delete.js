/* LilKangooMedia / 2026-11-26 — safe photo removal from Master Media Library.
 * Standalone UI enhancement: never rewrites the existing Studio editor or media code.
 * The server RPC re-checks admin identity and ALL known media references at deletion.
 * No Supabase Storage object or local website file is deleted. */
(()=>{'use strict';
 const app=document.getElementById('lkmStudio');
 if(!app)return;
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const MAX_BATCH=15;
 const config=window.LKM_CONFIG||{};
 const base=String(config.SUPABASE_URL||'').replace(/\/+$/,'');
 const anon=String(config.SUPABASE_ANON_KEY||'');
 const $=(selector,parent=document)=>parent.querySelector(selector);
 const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
 let injectScheduled=false,requesting=false;

 function selectedPhotos(){
  // Only process checked photo thumbnails VISIBLE ON THIS PAGE, never off-screen selections.
  return [...app.querySelectorAll('.studio-media-grid .studio-asset')].filter(card=>
   card.querySelector('input[data-media-select]')?.checked&&!card.querySelector('.studio-video-badge')
  ).map(card=>({id:card.querySelector('input[data-media-select]').dataset.mediaSelect,
    title:card.querySelector('.asset-name')?.textContent?.trim()||'Photo'})).filter(x=>UUID.test(x.id));
 }
 function activePhoto(){
  const form=$('#studioAssetForm',app);
  if(!form||!form.querySelector('input[name="alt_text"]'))return null; // No YouTube removal here.
  const id=form.querySelector('input[name="id"]')?.value;
  if(!UUID.test(id))return null;
  return {id,title:form.querySelector('input[name="title"]')?.value||'Photo'};
 }
 function installControls(){
  const mediaGrid=$('.studio-media-grid',app);
  if(!mediaGrid)return;
  const bulkArea=$('.studio-bulk .studio-buttons',app);
  if(bulkArea&&!$('#lkmDeleteSelected',bulkArea)){
    const btn=make('button','studio-btn danger lkm-media-delete-btn','Remove selected photos');
    btn.type='button';btn.id='lkmDeleteSelected';btn.setAttribute('aria-label','Remove selected photos from media library');
    bulkArea.append(btn);
  }
  const bulk=$('#lkmDeleteSelected',app);
  const sel=selectedPhotos();
  if(bulk){bulk.disabled=!sel.length||requesting;const label=sel.length?`Remove selected photos (${sel.length})`:'Remove selected photos';if(bulk.textContent!==label)bulk.textContent=label;}
  const form=$('#studioAssetForm',app);
  if(form&&activePhoto()&&!$('#lkmDeleteActive',app)){
   const box=make('div','lkm-media-delete-inline');
   const btn=make('button','studio-btn danger lkm-media-delete-btn','Remove this photo');
   btn.type='button';btn.id='lkmDeleteActive';
   box.append(btn,make('p','studio-help','Removes an unused photo from the media library only. Photos used by a gallery or service are protected. Original files are always retained.'));
   form.after(box);
  }
 }
 function scheduleInject(){if(injectScheduled)return;injectScheduled=true;queueMicrotask(()=>{injectScheduled=false;installControls();});}
 new MutationObserver(scheduleInject).observe(app,{subtree:true,childList:true});
 app.addEventListener('change',ev=>{if(ev.target.matches('input[data-media-select],#studioSelectAll'))scheduleInject();});
 scheduleInject();

 async function rpc(id,confirm){
  if(!UUID.test(id))throw Error('Invalid photo identifier.');
  if(!base.startsWith('https://')||!anon||!window.LKMStore?.authenticatedToken)throw Error('Admin / Supabase configuration is unavailable.');
  const jwt=await window.LKMStore.authenticatedToken();
  const res=await fetch(base+'/rest/v1/rpc/lkm_studio_remove_unused_photo',{
   method:'POST',cache:'no-store',headers:{apikey:anon,Authorization:'Bearer '+jwt,'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({p_asset_id:id,p_confirm:!!confirm})
  });
  const body=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(String(body.message||body.hint||`Supabase error ${res.status}`).slice(0,320));
  if(!body||typeof body!=='object'||typeof body.can_remove!=='boolean')throw Error('Invalid server response. No photo was removed by this action.');
  return body;
 }
 const dlg=make('dialog','lkm-media-delete-dialog');dlg.id='lkmMediaRemoveDialog';document.body.append(dlg);
 function clearDialog(){dlg.replaceChildren();}
 function button(label,cls,fn){const b=make('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
 function startDialog(title){
  clearDialog();
  const heading=make('div','lkm-media-delete-header');
  heading.append(make('h2','',title),button('× Close','studio-btn ghost',()=>dlg.close()));
  dlg.append(heading);const body=make('div','lkm-media-delete-body');dlg.append(body);
  const foot=make('div','lkm-media-delete-footer');dlg.append(foot);
  if(!dlg.open)dlg.showModal();return {body,foot};
 }
 function errorBlock(message,parent){parent.append(make('p','lkm-media-delete-error',message));}
 function renderPreview(photos,results){
  const {body,foot}=startDialog('Remove photos from Master Media Library');
  const allowed=results.filter(r=>r?.response?.can_remove===true);
  const blocked=results.filter(r=>!r?.response?.can_remove);
  body.append(make('p','lkm-media-delete-lead','Files remain in website assets, Supabase Storage and external sources. Only unused library records can be removed. No gallery, service or cover will be changed.'));
  body.append(make('p','lkm-media-delete-total',`${allowed.length} ready to remove · ${blocked.length} protected / unavailable`));
  const list=make('div','lkm-media-delete-list');
  for(const entry of results){
   const item=make('div','lkm-media-delete-item');
   const status=!!entry.response?.can_remove;
   const title=make('strong','',entry.response?.title||entry.photo.title);
   const info=make('span',status?'lkm-media-delete-ready':'lkm-media-delete-protected',status?'Ready — no references':'Protected — still in use');
   item.append(title,info);
   if(!status){
    const r=entry.response;
    const details=r?`Assignments: ${r.placements||0}; existing gallery images: ${r.legacy_images||0}; service links: ${r.services||0}.`:
      (entry.error||'Unable to check this photo.');
    item.append(make('small','',details));
   }
   list.append(item);
  }
  body.append(list);
  if(blocked.length)body.append(make('p','lkm-media-delete-note','Protected photos can be removed only after disconnecting their gallery/service assignments and replacing any cover. Existing “× Remove” controls in Assignments & usage remain available.'));
  foot.append(button('Cancel','studio-btn ghost',()=>dlg.close()));
  if(!allowed.length)return;
  const confirmArea=make('label','lkm-media-delete-confirm');
  confirmArea.append(make('span','',`Type REMOVE to delete ${allowed.length} unused photo record${allowed.length===1?'':'s'}:`));
  const input=make('input','studio-input');input.autocomplete='off';input.spellcheck=false;input.placeholder='REMOVE';input.maxLength=6;
  confirmArea.append(input);body.append(confirmArea);
  const submit=button(`Remove ${allowed.length} photo${allowed.length===1?'':'s'}`,'studio-btn danger',()=>void performRemoval(allowed,submit));
  submit.disabled=true;input.addEventListener('input',()=>{submit.disabled=input.value.trim()!=='REMOVE'||requesting;});foot.append(submit);
 }
 async function performRemoval(allowed,submit){
  if(requesting)return;requesting=true;submit.disabled=true;submit.textContent='Checking and removing…';
  const good=[],failed=[];
  // Each server call rechecks usage in a transaction; no client-side trust or cascade deletion.
  for(const entry of allowed){
    try{const res=await rpc(entry.photo.id,true);
     if(res.removed===true)good.push(entry);else failed.push(`${entry.photo.title}: ${res.reason||'Still used elsewhere'}`);
    }catch(err){failed.push(`${entry.photo.title}: ${String(err.message||err).slice(0,160)}`)}
  }
  requesting=false;
  const {body,foot}=startDialog('Media Library removal result');
  body.append(make('p','lkm-media-delete-total',`${good.length} removed · ${failed.length} protected or failed`));
  body.append(make('p','lkm-media-delete-lead','Original files were not deleted. Other project and service content was not modified.'));
  if(failed.length)errorBlock(failed.join(' | '),body);
  foot.append(button('Close','studio-btn ghost',()=>dlg.close()));
  if(good.length)foot.append(button('Reload Media Library','studio-btn primary',()=>location.reload()));
 }
 async function previewRemoval(photos){
  if(requesting||!photos.length)return;
  if(photos.length>MAX_BATCH){const {body,foot}=startDialog('Too many photos selected');errorBlock(`Select up to ${MAX_BATCH} photos on one page, then retry.`,body);foot.append(button('Close','studio-btn ghost',()=>dlg.close()));return;}
  requesting=true;
  const {body}=startDialog('Checking photo usage…');body.append(make('p','lkm-media-delete-lead',`Checking ${photos.length} photo${photos.length===1?'':'s'} against the current Supabase database.`));
  try{
   // Bounded, sequential preview avoids swamping a shared Supabase project.
   const results=[];
   for(const photo of photos){try{results.push({photo,response:await rpc(photo.id,false)});}catch(err){results.push({photo,error:String(err.message||err)});}}
   requesting=false;renderPreview(photos,results);
  }catch(err){requesting=false;const {body,foot}=startDialog('Unable to verify media');errorBlock(String(err.message||err),body);foot.append(button('Close','studio-btn ghost',()=>dlg.close()));}
 }
 app.addEventListener('click',ev=>{
  const target=ev.target.closest?.('#lkmDeleteSelected,#lkmDeleteActive');if(!target)return;
  ev.preventDefault();ev.stopPropagation();
  const photos=target.id==='lkmDeleteActive'?[activePhoto()].filter(Boolean):selectedPhotos();
  void previewRemoval(photos);
 },true);
})();

const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","Access-Control-Allow-Origin":"*","Referrer-Policy":"no-referrer"}});
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("");
const validId=x=>/^[a-f0-9]{48}$/.test(x);
const secretOK=(env,key)=>typeof env.BUILDER_KEY==="string"&&env.BUILDER_KEY.length>=32&&key===env.BUILDER_KEY;
async function cryptKey(env){return crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.BUILDER_KEY)),{name:"AES-GCM"},false,["encrypt","decrypt"]);}
async function seal(value,env){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},await cryptKey(env),new TextEncoder().encode(value));return {iv:[...iv],data:[...new Uint8Array(data)]};}
async function unseal(value,env){return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(value.iv)},await cryptKey(env),new Uint8Array(value.data)));}
function providerURL(input,env){const u=new URL(input);const hosts=(env.PROVIDER_HOSTS||"").split(",").map(s=>s.trim().toLowerCase());if(u.protocol!=="https:"||u.port||u.username||u.password||u.search||u.hash||!hosts.includes(u.hostname)||!u.pathname.endsWith("/manifest.json"))throw Error("Provider must be an approved HTTPS manifest host.");return u;}
export class MarathonPlaylist {
 constructor(ctx,env){this.ctx=ctx;this.env=env;}
 async fetch(request){
  const route=decodeURIComponent(new URL(request.url).pathname);
  if(request.method==="POST"&&route==="/create"){
   if(await this.ctx.storage.get("playlist"))return reply({error:"Already exists"},409);
   await this.ctx.storage.put("playlist",await request.json());return reply({ok:true});
  }
  const p=await this.ctx.storage.get("playlist");if(!p)return reply({error:"Not found"},404);
  if(request.method==="DELETE"&&route==="/delete"){if(request.headers.get("X-Manage-Key")!==p.manage)return reply({error:"Not found"},404);await this.ctx.storage.deleteAll();return reply({ok:true});}
  if(request.method!=="GET")return reply({error:"Method not allowed"},405);
  const id="3hpm-marathon-"+p.id, summary={id,type:"series",name:p.name,description:"Your ordered movie marathon.",...(p.movies[0].poster?{poster:p.movies[0].poster}:{})};
  if(route==="/manifest.json")return reply({id:"ca.3hpm.marathon."+p.id,version:"0.3.1",name:p.name,description:"Personal movie marathon",types:["series"],resources:["catalog",{name:"meta",types:["series"],idPrefixes:[id]},{name:"stream",types:["series"],idPrefixes:[id]}],idPrefixes:[id],catalogs:[{type:"series",id:"queue",name:p.name}]});
  if(route==="/catalog/series/queue.json")return reply({metas:[summary]});
  if(route==="/meta/series/"+id+".json")return reply({meta:{...summary,videos:p.movies.map((m,i)=>({id:id+":1:"+(i+1),title:m.title,season:1,episode:i+1,...(m.poster?{thumbnail:m.poster}:{})}))}});
  const index=p.movies.findIndex((m,i)=>route==="/stream/series/"+id+":1:"+(i+1)+".json");
  if(index<0)return reply({error:"Not found"},404);
  try{const u=providerURL(await unseal(p.provider,this.env),this.env);u.pathname=u.pathname.slice(0,-13)+"stream/movie/"+p.movies[index].imdbId+".json";const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error();const d=await r.json();const streams=(Array.isArray(d.streams)?d.streams:[]).filter(s=>{try{const u=new URL(s.url);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}}).slice(0,50).map(s=>({...s,behaviorHints:{...s.behaviorHints,bingeGroup:"marathon:"+ (s.behaviorHints?.bingeGroup||"default")}}));return reply({streams});}catch{return reply({streams:[]});}
 }
}
export async function builder(request,env){
 const u=new URL(request.url), path=u.pathname;
 if(path==="/"||path==="/builder")return new Response(PAGE,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://image.tmdb.org; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
 if(path.startsWith("/p/")){
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, DELETE, OPTIONS","Access-Control-Allow-Headers":"*"}});
  const [, ,id,...rest]=path.split("/");if(!validId(id)||!env.PLAYLISTS)return reply({error:"Not found"},404);
  const route="/"+rest.join("/");if(route==="/create")return reply({error:"Not found"},404);
  return env.PLAYLISTS.get(env.PLAYLISTS.idFromName(id)).fetch(new Request("https://playlist.internal"+route,request));
 }
 if(!path.startsWith("/api/"))return null;
 if(request.method!=="POST")return reply({error:"Method not allowed"},405);
 if(!secretOK(env,request.headers.get("X-Builder-Key")))return reply({error:"Invalid beta access key"},403);
 if(!env.PLAYLISTS)return reply({error:"Storage not configured"},503);
 try{
  const raw=await request.text();if(raw.length>32000)return reply({error:"Request too large"},413);const b=JSON.parse(raw);
  if(path==="/api/search"||path==="/api/create"){
   if(typeof b.tmdbKey!=="string"||! /^[a-fA-F0-9]{32}$/.test(b.tmdbKey.trim()))return reply({error:"Enter a valid 32-character TMDB API key."},400);
  }
  if(path==="/api/search"){
   const q=String(b.query||"").trim().slice(0,100);if(q.length<2)return reply({movies:[]});
   const url=new URL("https://api.themoviedb.org/3/search/movie");url.searchParams.set("query",q);url.searchParams.set("include_adult","false");url.searchParams.set("api_key",b.tmdbKey.trim());
   const r=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("Movie search unavailable");
   const data=await r.json();return reply({movies:(data.results||[]).slice(0,12).map(m=>({tmdbId:m.id,title:m.title,year:(m.release_date||"").slice(0,4),poster:m.poster_path?"https://image.tmdb.org/t/p/w185"+m.poster_path:""}))});
  }
  if(path==="/api/create"){
   const name=String(b.name||"").trim();if(!name||name.length>100||!Array.isArray(b.movies)||b.movies.length<2||b.movies.length>30)return reply({error:"Enter a name and 2–30 movies."},400);
   const provider=providerURL(b.provider,env);const movies=[];
   for(const m of b.movies){
    if(!Number.isSafeInteger(m.tmdbId)||m.tmdbId<1)throw Error("Invalid movie selection");
    const r=await fetch("https://api.themoviedb.org/3/movie/"+m.tmdbId+"?append_to_response=external_ids&api_key="+encodeURIComponent(b.tmdbKey.trim()),{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("Could not verify movie metadata");
    const d=await r.json(),imdbId=d.external_ids?.imdb_id||d.imdb_id;if(!/^tt\d{7,12}$/.test(imdbId||""))throw Error("A selected movie has no IMDb ID");
    movies.push({imdbId,title:d.title,poster:d.poster_path?"https://image.tmdb.org/t/p/w185"+d.poster_path:""});
   }
   const id=random(),manage=random();const p={id,manage,name,movies,provider:await seal(provider.href,env)};
   const r=await env.PLAYLISTS.get(env.PLAYLISTS.idFromName(id)).fetch("https://playlist.internal/create",{method:"POST",body:JSON.stringify(p)});if(!r.ok)throw Error("Could not save playlist");
   return reply({manifest:u.origin+"/p/"+id+"/manifest.json",manage});
  }
  return reply({error:"Not found"},404);
 }catch(e){return reply({error: e instanceof SyntaxError?"Invalid request":(["Provider must be an approved HTTPS manifest host.","Movie search unavailable","Invalid movie selection","Could not verify movie metadata","A selected movie has no IMDb ID","Could not save playlist"].includes(e.message)?e.message:"Request failed; check configuration.")},400);}
}
const PAGE=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Movie Marathon | 3HPM</title><style>
*{box-sizing:border-box}body{background:#11131a;color:#f5f5f7;font:16px system-ui;margin:0}main{max-width:750px;margin:auto;padding:28px 18px}h1{font-size:clamp(32px,8vw,62px);letter-spacing:-.06em;margin:0;color:#f8cb75}h2{font-size:19px}p,small{color:#b9bdc9}section{background:#1c202b;border:1px solid #373d4b;border-radius:16px;padding:18px;margin:18px 0}label{display:block;margin:12px 0 5px}input{width:100%;padding:13px;background:#11131a;color:white;border:1px solid #555d70;border-radius:8px;font:inherit}button{background:#f8cb75;color:#171717;border:0;border-radius:8px;padding:11px;font:600 14px system-ui;cursor:pointer}button:disabled{opacity:.5}button.secondary{background:#353d4f;color:white}.row{display:flex;gap:8px;align-items:center;margin:10px 0}.row input,.grow{flex:1;min-width:0}.movie{border-bottom:1px solid #373d4b;padding:8px 0}.movie img{width:45px;border-radius:5px}.movie span{overflow-wrap:anywhere}#status{white-space:pre-wrap}#output{overflow-wrap:anywhere}a{color:#f8cb75}footer{font-size:13px;color:#aeb4c2}
</style><main><small>3 HOLE PUNCH MEDIA / PRIVATE BETA</small><h1>MOVIE MARATHON</h1><p>Build a movie queue. Install it in Nuvio. Let the next movie roll.</p><section><label for="key">Beta access key</label><input id="key" type="password" autocomplete="off"><label for="tmdb">Your TMDB API key</label><input id="tmdb" type="password" autocomplete="off" maxlength="32" placeholder="32-character API key"><p><small><a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer">Get a TMDB API key</a>. Used for movie searches and metadata lookup only; not saved with your playlist.</small></p><label for="name">Playlist name</label><input id="name" maxlength="100" placeholder="Friday Night Marathon"><label for="query">Find movies</label><div class="row"><input id="query" placeholder="Search by title"><button id="search">Search</button></div><div id="results"></div></section><section><h2>Playback order <span id="count">0</span></h2><div id="queue"></div><small>Choose 2–30 movies. Use arrows to reorder.</small></section><section><label for="provider">Authorized stream provider manifest URL</label><input id="provider" type="password" autocomplete="off" placeholder="https://…/manifest.json"><p><small>Provider URL is encrypted at rest. Your private install URL grants access to playback links; keep it private. Use only authorized streams. Native TorBox Instant is not supported.</small></p><button id="generate">Generate private add-on</button><p id="status" role="status"></p><div id="output"></div></section><footer>Movie metadata and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer></main><script>
const $=id=>document.getElementById(id),queue=[];function node(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e}function btn(label,fn){const b=node("button",label);b.className="secondary";b.onclick=fn;return b}function movieRow(m){const r=node("div");r.className="row movie";if(m.poster){const img=node("img");img.src=m.poster;img.alt="";r.append(img)}const t=node("span",m.title+(m.year?" ("+m.year+")":""));t.className="grow";r.append(t);return r}function render(){ $("queue").replaceChildren();$("count").textContent=queue.length;queue.forEach((m,i)=>{const r=movieRow(m);const up=btn("↑",()=>{[queue[i-1],queue[i]]=[queue[i],queue[i-1]];render()});up.disabled=i===0;const down=btn("↓",()=>{[queue[i+1],queue[i]]=[queue[i],queue[i+1]];render()});down.disabled=i===queue.length-1;r.append(up,down,btn("Remove",()=>{queue.splice(i,1);render()}));$("queue").append(r)})}
async function api(path,data){const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json","X-Builder-Key":$("key").value},body:JSON.stringify({...data,tmdbKey:$("tmdb").value.trim()})});const d=await r.json();if(!r.ok)throw Error(d.error||"Request failed");return d}
$("search").onclick=async()=>{try{$("status").textContent="Searching…";const d=await api("/api/search",{query:$("query").value});$("results").replaceChildren();d.movies.forEach(m=>{const r=movieRow(m);r.append(btn("Add",()=>{if(queue.length<30){queue.push(m);render()}}));$("results").append(r)});$("status").textContent=d.movies.length?"":"No movies found."}catch(e){$("status").textContent=e.message}};$("query").onkeydown=e=>{if(e.key==="Enter")$("search").click()};
$("generate").onclick=async()=>{const b=$("generate");b.disabled=true;$("output").replaceChildren();$("status").textContent="Creating playlist…";try{const d=await api("/api/create",{name:$("name").value,movies:queue,provider:$("provider").value});$("provider").value="";$("status").textContent="Your add-on is ready. Save both private values.";const link=node("input");link.readOnly=true;link.value=d.manifest;const key=node("input");key.readOnly=true;key.value=d.manage;$("output").append(node("label","Private manifest URL"),link,btn("Copy manifest",()=>navigator.clipboard.writeText(link.value)),node("label","Deletion key"),key,btn("Copy deletion key",()=>navigator.clipboard.writeText(key.value)),btn("Delete playlist",async()=>{if(confirm("Delete this playlist permanently?")){const r=await fetch(d.manifest.replace("/manifest.json","/delete"),{method:"DELETE",headers:{"X-Manage-Key":key.value}});$("status").textContent=r.ok?"Deleted.":"Deletion failed.";if(r.ok)$("output").replaceChildren()}}))}catch(e){$("status").textContent=e.message}finally{b.disabled=false}};render();
</script></html>`;
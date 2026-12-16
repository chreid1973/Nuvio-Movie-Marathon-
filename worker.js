import { builder, MarathonPlaylist } from "./builder.js";
export { MarathonPlaylist };
const ID = '3hpm-marathon-test-long';
const CATALOG = 'marathon-test';
const SAMPLE = 'https://uploads.video-commander.com/sample/BigBuckBunny.mp4';
const films = [
  { title: 'Long Test Clip 1' },
  { title: 'Long Test Clip 2' },
  { title: 'Long Test Clip 3' },
];
const manifest = {
  id: 'ca.3hpm.movie-marathon.test', version: '0.3.2',
  name: '3HPM Movie Marathon (POC)',
  description: 'Three full-length sample videos presented as a virtual series to test sequential autoplay.',
  types: ['series'], resources: ['catalog', {name:'meta',types:['series'],idPrefixes:[ID]}, {name:'stream',types:['series'],idPrefixes:[ID]}],
  catalogs: [{type:'series',id:CATALOG,name:'Movie Marathon Long Test'}],
  idPrefixes: [ID],
};
const meta = {
  id: ID, type:'series', name:'Movie Marathon Long Test',
  description:'Play the first clip and see whether Nuvio automatically starts clips 2 and 3.',
  posterShape:'landscape',
  videos: films.map((f,i)=>({id:`${ID}:1:${i+1}`,title:f.title,season:1,episode:i+1,released:'2020-01-01T00:00:00.000Z'})),
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'*','Cache-Control':'no-store'}});}

const PRIVATE_ID='3hpm-marathon-movies';
async function privateQueue(request,env,path){
  const parts=path.split('/');
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(env.MARATHON_KEY||'') || parts[2]!==env.MARATHON_KEY)return json({error:'Not found'},404);
  const route='/'+parts.slice(3).join('/');
  let queue,provider;
  try {
    queue=JSON.parse(env.MOVIE_QUEUE_JSON||'[]');
    if(!Array.isArray(queue)||queue.length<2||queue.length>50||!queue.every(m=>m&&/^tt[0-9]{7,12}$/.test(m.imdbId)&&typeof m.title==='string'&&m.title.length>0&&m.title.length<=200))throw Error();
    provider=new URL(env.STREAM_PROVIDER_MANIFEST);
    if(provider.protocol!=='https:'||provider.username||provider.password||!provider.pathname.endsWith('/manifest.json')||provider.search||provider.hash)throw Error();
  }catch{return json({error:'Private queue configuration incomplete or invalid'},503);}
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(queue)));
  const id=PRIVATE_ID+'-'+Array.from(new Uint8Array(bytes)).slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('');
  const name='My Movie Marathon';
  const summary={id,type:'series',name,description:'Your ordered movie queue.'};
  if(route==='/manifest.json')return json({id:'ca.3hpm.movie-marathon.private',version:'0.2.0',name:'3HPM Movie Marathon (Private)',description:'Play authorized movie streams in playlist order.',types:['series'],resources:['catalog',{name:'meta',types:['series'],idPrefixes:[PRIVATE_ID]},{name:'stream',types:['series'],idPrefixes:[PRIVATE_ID]}],catalogs:[{type:'series',id:'movie-queue',name}],idPrefixes:[PRIVATE_ID]});
  if(route==='/catalog/series/movie-queue.json')return json({metas:[summary]});
  if(route==='/meta/series/'+id+'.json')return json({meta:{...summary,videos:queue.map((m,i)=>({id:id+':1:'+(i+1),season:1,episode:i+1,title:m.title, ...(typeof m.thumbnail==='string'&&m.thumbnail.startsWith('https://')?{thumbnail:m.thumbnail}:{})}))}});
  const index=queue.findIndex((_,i)=>route==='/stream/series/'+id+':1:'+(i+1)+'.json');
  if(index<0)return route.startsWith('/stream/')?json({streams:[]}):json({error:'Not found'},404);
  const movie=queue[index];
  provider.pathname=provider.pathname.slice(0,-'manifest.json'.length)+'stream/movie/'+movie.imdbId+'.json';
  try{
    const response=await fetch(provider.toString(),{redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}});
    if(!response.ok)throw Error();
    const data=await response.json();
    const streams=(Array.isArray(data.streams)?data.streams:[]).filter(s=>{try{const u=new URL(s.url);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}).slice(0,50).map(s=>({
      ...s,behaviorHints:{...s.behaviorHints,bingeGroup:'3hpm-movies:'+ (typeof s.behaviorHints?.bingeGroup==='string'?s.behaviorHints.bingeGroup:'default')}
    }));
    console.log(JSON.stringify({event:'private_movie_resolution',episode:index+1,count:streams.length}));
    return json({streams});
  }catch{console.log(JSON.stringify({event:'private_movie_resolution_failed',episode:index+1}));return json({streams:[]});}
}


const collectionId='3hpm-marathon-collection-test';
const collectionMovies=[
 {id:'tt0078748',type:'movie',name:'Alien',title:'Alien',releaseInfo:'1979',season:1,episode:1},
 {id:'tt0090605',type:'movie',name:'Aliens',title:'Aliens',releaseInfo:'1986',season:1,episode:2},
 {id:'tt0103644',type:'movie',name:'Alien 3',title:'Alien 3',releaseInfo:'1992',season:1,episode:3}
];
function collectionTest(path){
 const route=path.slice('/collection-test'.length);
 const summary={id:collectionId,type:'collection',name:'Movie Marathon Collection Test',description:'Three movies with original IMDb IDs. Uses installed movie sources.',poster:'https://images.metahub.space/poster/medium/tt0078748/img'};
 if(route==='/manifest.json')return json({id:'ca.3hpm.marathon.collection.test',version:'0.1.0',name:'3HPM Marathon Collection Test',description:summary.description,types:['collection'],resources:['catalog',{name:'meta',types:['collection'],idPrefixes:[collectionId]}],idPrefixes:[collectionId],catalogs:[{type:'collection',id:'marathon-collection',name:'Movie Marathon Collection Test'}]});
 if(route==='/catalog/collection/marathon-collection.json')return json({metas:[summary]});
 if(route==='/meta/collection/'+collectionId+'.json')return json({meta:{...summary,collection:collectionMovies,videos:collectionMovies}});
 return json({error:'Not found'},404);
}

export default {async fetch(request,env){
  if(new URL(request.url).pathname.startsWith('/collection-test/')){if(request.method==='OPTIONS')return json({});if(request.method!=='GET')return json({error:'Method not allowed'},405);return collectionTest(decodeURIComponent(new URL(request.url).pathname));}
  const built=await builder(request,env);
  if(built)return built;
  if(request.method==='OPTIONS')return json({});
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  const path=decodeURIComponent(new URL(request.url).pathname);
  if(path.startsWith('/private/'))return privateQueue(request,env,path);
  if(path==='/manifest.json')return json(manifest);
  if(path===`/catalog/series/${CATALOG}.json` || path.startsWith(`/catalog/series/${CATALOG}/`))return json({metas:[{id:meta.id,type:meta.type,name:meta.name,poster:meta.poster,posterShape:meta.posterShape,description:meta.description}]});
  if(path===`/meta/series/${ID}.json`)return json({meta});
  const i=films.findIndex((_,i)=>path===`/stream/series/${ID}:1:${i+1}.json`);
  if(i>=0){console.log(JSON.stringify({event:'marathon_stream_requested',episode:i+1}));return json({streams:[{name:'Movie Marathon Long Test',title:films[i].title,url:SAMPLE+'?episode='+(i+1),behaviorHints:{bingeGroup:'3hpm-marathon-test',notWebReady:false}}]});}
  if(path.startsWith('/stream/'))return json({streams:[]});
  if(path==='/')return json({name:manifest.name,install:new URL('/manifest.json',request.url).href});
  return json({error:'Not found'},404);
}};

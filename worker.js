const ID = '3hpm-marathon-test';
const CATALOG = 'marathon-test';
const BASE = 'https://storage.googleapis.com/gtv-videos-bucket/sample/';
const films = [
  { title: 'For Bigger Blazes', file: 'ForBiggerBlazes.mp4' },
  { title: 'For Bigger Escapes', file: 'ForBiggerEscapes.mp4' },
  { title: 'For Bigger Fun', file: 'ForBiggerFun.mp4' },
];
const manifest = {
  id: 'ca.3hpm.movie-marathon.test', version: '0.1.0',
  name: '3HPM Movie Marathon (POC)',
  description: 'Three short sample videos presented as a virtual series to test sequential autoplay.',
  types: ['series'], resources: ['catalog', {name:'meta',types:['series'],idPrefixes:[ID]}, {name:'stream',types:['series'],idPrefixes:[ID]}],
  catalogs: [{type:'series',id:CATALOG,name:'Movie Marathon Test'}],
  idPrefixes: [ID],
};
const meta = {
  id: ID, type:'series', name:'Movie Marathon Test',
  description:'Play the first clip and see whether Nuvio automatically starts clips 2 and 3.',
  poster: BASE+'images/ForBiggerBlazes.jpg', posterShape:'landscape',
  videos: films.map((f,i)=>({id:`${ID}:1:${i+1}`,title:f.title,season:1,episode:i+1,thumbnail:BASE+'images/'+f.file.replace('.mp4','.jpg'),released:'2020-01-01T00:00:00.000Z'})),
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'*','Cache-Control':'no-store'}});}
export default {async fetch(request){
  if(request.method==='OPTIONS')return json({});
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  const path=decodeURIComponent(new URL(request.url).pathname);
  if(path==='/manifest.json')return json(manifest);
  if(path===`/catalog/series/${CATALOG}.json` || path.startsWith(`/catalog/series/${CATALOG}/`))return json({metas:[{id:meta.id,type:meta.type,name:meta.name,poster:meta.poster,posterShape:meta.posterShape,description:meta.description}]});
  if(path===`/meta/series/${ID}.json`)return json({meta});
  const i=films.findIndex((_,i)=>path===`/stream/series/${ID}:1:${i+1}.json`);
  if(i>=0)return json({streams:[{name:'Movie Marathon Test',title:films[i].title,url:BASE+films[i].file,behaviorHints:{bingeGroup:'3hpm-marathon-test',notWebReady:false}}]});
  if(path.startsWith('/stream/'))return json({streams:[]});
  if(path==='/')return json({name:manifest.name,install:new URL('/manifest.json',request.url).href});
  return json({error:'Not found'},404);
}};

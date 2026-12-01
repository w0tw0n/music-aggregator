// SONORA multi-catalogue search proxy.
// Configure optional provider credentials in Vercel Environment Variables.
// Never expose provider secrets in browser code.
const json = async (url, options={}) => {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error('Provider returned HTTP ' + response.status);
  return response.json();
};
const text = (v) => String(v ?? '');
const normalize = (source, rows) => rows.filter(Boolean).map(x => ({...x, source}));
async function audius(q) {
  const data = await json('https://api.audius.co/v1/tracks/search?query='+encodeURIComponent(q)+'&limit=12&sort_method=relevant');
  return normalize('Audius', (data.data||[]).map(t=>({
    id:'aud-'+t.id, title:t.title, artist:t.user?.name||'Audius artist',
    art:t.artwork?.['480x480']||t.artwork?.['150x150']||'',
    stream:'https://api.audius.co/v1/tracks/'+encodeURIComponent(t.id)+'/stream',
    link:t.permalink||'https://audius.co', duration:t.duration||0, playable:true
  })));
}
async function deezer(q) {
  const data=await json('https://api.deezer.com/search/track?q='+encodeURIComponent(q)+'&limit=12');
  return normalize('Deezer',(data.data||[]).map(t=>({
    id:'dz-'+t.id,title:t.title,artist:t.artist?.name||'',
    art:t.album?.cover_medium||t.album?.cover||'',stream:t.preview||'',
    link:t.link||'https://www.deezer.com',duration:t.duration||0,
    playable:!!t.preview,playbackType:t.preview?'preview':'external'
  })));
}
async function internetArchive(q) {
  const phrase=q.replace(/[\\"]/g,' ').replace(/\s+/g,' ').trim();
  if(!phrase) return [];
  const params=new URLSearchParams({
    q:'mediatype:audio AND (title:"'+phrase+'" OR creator:"'+phrase+'")',
    rows:'10',page:'1',output:'json'
  });
  for(const field of ['identifier','title','creator','year','mediatype']) params.append('fl[]',field);
  const data=await json('https://archive.org/advancedsearch.php?'+params.toString());
  return normalize('Internet Archive',(data.response?.docs||[]).filter(x=>x.identifier).map(x=>({
    id:'ia-'+x.identifier,title:x.title||x.identifier,artist:x.creator||'Internet Archive',
    art:'https://archive.org/services/img/'+encodeURIComponent(x.identifier),
    link:'https://archive.org/details/'+encodeURIComponent(x.identifier),
    archiveId:x.identifier,playbackType:'archive-embed',playable:true,year:x.year||''
  })));
}
async function radioBrowser(q) {
  const params=new URLSearchParams({name:q,limit:'12',hidebroken:'true'});
  const data=await json('https://de1.api.radio-browser.info/json/stations/search?'+params.toString(),{
    headers:{'User-Agent':'SONORA/1.0 (web music discovery)','Accept':'application/json'}
  });
  return normalize('Radio Browser',(Array.isArray(data)?data:[]).filter(s=>(s.url_resolved||s.url)&&s.lastcheckok!==0).map(s=>{
    const rawStream=s.url_resolved||s.url||'';
    const secureStream=/^https:\/\//i.test(rawStream)?rawStream:'';
    return {
      id:'rb-'+s.stationuuid,title:s.name||'Radio station',
      artist:[s.country,s.codec,s.bitrate?String(s.bitrate)+' kbps':''].filter(Boolean).join(' · ')||'Internet radio',
      art:s.favicon||'',stream:secureStream,
      link:s.homepage||'https://www.radio-browser.info',
      stationUuid:s.stationuuid,playable:!!secureStream,playbackType:secureStream?'radio':'external',codec:s.codec||''
    };
  }));
}
async function jamendo(q) {
  if(!process.env.JAMENDO_CLIENT_ID) return [];
  const u='https://api.jamendo.com/v3.0/tracks/?client_id='+encodeURIComponent(process.env.JAMENDO_CLIENT_ID)+'&format=json&limit=12&audioformat=mp32&namesearch='+encodeURIComponent(q);
  const data=await json(u);
  return normalize('Jamendo',(data.results||[]).map(t=>({
    id:'jam-'+t.id,title:t.name,artist:t.artist_name||'',
    art:t.album_image||t.image||'',stream:t.audio||'',link:t.shareurl||'https://www.jamendo.com',
    duration:t.duration||0,playable:!!t.audio
  })));
}
async function lastfm(q) {
  if(!process.env.LASTFM_API_KEY) return [];
  const u='https://ws.audioscrobbler.com/2.0/?method=track.search&track='+encodeURIComponent(q)+'&api_key='+encodeURIComponent(process.env.LASTFM_API_KEY)+'&format=json&limit=12';
  const data=await json(u);
  return normalize('Last.fm',(data.results?.trackmatches?.track||[]).map(t=>({
    id:'lfm-'+(t.mbid||t.name+'-'+t.artist),title:t.name,artist:t.artist,
    art:t.image?.find(i=>i.size==='large')?.['#text']||'',
    link:t.url||'https://www.last.fm',playable:false
  })));
}
async function spotify(q) {
  if(!process.env.SPOTIFY_CLIENT_ID||!process.env.SPOTIFY_CLIENT_SECRET) return [];
  const basic=Buffer.from(process.env.SPOTIFY_CLIENT_ID+':'+process.env.SPOTIFY_CLIENT_SECRET).toString('base64');
  const auth=await json('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:'Basic '+basic,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
  const data=await json('https://api.spotify.com/v1/search?q='+encodeURIComponent(q)+'&type=track&limit=10',{headers:{Authorization:'Bearer '+auth.access_token}});
  return normalize('Spotify',(data.tracks?.items||[]).map(t=>({
    id:'sp-'+t.id,title:t.name,artist:t.artists?.map(a=>a.name).join(', ')||'',
    art:t.album?.images?.[1]?.url||t.album?.images?.[0]?.url||'',
    link:t.external_urls?.spotify||'https://open.spotify.com',playable:false
  })));
}
async function soundcloud(q) {
  if(!process.env.SOUNDCLOUD_CLIENT_ID||!process.env.SOUNDCLOUD_CLIENT_SECRET) return [];
  const basic=Buffer.from(process.env.SOUNDCLOUD_CLIENT_ID+':'+process.env.SOUNDCLOUD_CLIENT_SECRET).toString('base64');
  const auth=await json('https://secure.soundcloud.com/oauth/token',{method:'POST',headers:{Authorization:'Basic '+basic,accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
  const data=await json('https://api.soundcloud.com/tracks?q='+encodeURIComponent(q)+'&access=playable&limit=10&linked_partitioning=true',{headers:{Authorization:'OAuth '+auth.access_token}});
  return normalize('SoundCloud',(data.collection||[]).map(t=>({
    id:'sc-'+(t.urn||t.id),title:t.title,artist:t.user?.username||'',
    art:t.artwork_url||t.user?.avatar_url||'',stream:'',
    link:t.permalink_url||'https://soundcloud.com',playable:!!t.permalink_url,playbackType:'soundcloud-widget'
  })));
}
const providers=[
  ['Audius',audius],['Deezer',deezer],['Radio Browser',radioBrowser],
  ['Internet Archive',internetArchive],['Jamendo',jamendo],
  ['Last.fm',lastfm],['Spotify',spotify],['SoundCloud',soundcloud]
];
export default async function handler(req,res) {
  res.setHeader('Cache-Control','s-maxage=60, stale-while-revalidate=300');
  if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
  const q=text(req.query?.q).trim();
  if(!q) return res.status(400).json({error:'Missing q'});
  if(q.length>200) return res.status(400).json({error:'Query too long'});
  const settled=await Promise.allSettled(providers.map(async ([name,fn])=>({name,items:await fn(q)})));
  const results=settled.flatMap((r)=>r.status==='fulfilled'?r.value.items:[]);
  const isConfigured=(name)=>name==='Audius'||name==='Deezer'||name==='Radio Browser'||name==='Internet Archive'||
    (name==='Jamendo'?!!process.env.JAMENDO_CLIENT_ID:
     name==='Last.fm'?!!process.env.LASTFM_API_KEY:
     name==='Spotify'?!!(process.env.SPOTIFY_CLIENT_ID&&process.env.SPOTIFY_CLIENT_SECRET):
     !!(process.env.SOUNDCLOUD_CLIENT_ID&&process.env.SOUNDCLOUD_CLIENT_SECRET));
  const sources=providers.map(([name],i)=>{
    const configured=isConfigured(name);
    return {
      name,
      status:!configured?'not_configured':settled[i].status==='fulfilled'?'active':'unavailable',
      count:settled[i].status==='fulfilled'?settled[i].value.items.length:0,
      configured
    };
  });
  return res.status(200).json({query:q,results,sources});
}

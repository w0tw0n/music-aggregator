export default async function handler(req,res) {
  res.setHeader('Cache-Control', 'no-store');
  if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
  const uuid=String(req.query?.uuid||'').trim();
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(uuid)) {
    return res.status(400).json({error:'Invalid station UUID'});
  }
  try {
    const response=await fetch('https://de1.api.radio-browser.info/json/url/'+encodeURIComponent(uuid),{
      headers:{'User-Agent':'SONORA/1.0 (web music discovery)','Accept':'application/json'}
    });
    if(!response.ok) return res.status(502).json({error:'Radio Browser click counter unavailable'});
    const data=await response.json();
    return res.status(200).json({ok:data?.ok===true||data?.ok==='true'});
  } catch(e) {
    return res.status(502).json({error:'Could not count radio station play'});
  }
}

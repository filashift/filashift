import {useEffect,useState} from "react";
import {Wrench,Drill,Layers,Waypoints,Flame,Wind,Brush,Droplet,Package,Cog} from "lucide-react";
import {useLang} from "@/lib/i18n";
import {dataUrl} from "@/lib/seo";
import {loadShopConfig} from "@/lib/shop";
import {categoryIds,partsCopy} from "@/lib/parts-copy";
import type {BuyingNotes} from "@/lib/parts-editorial";

type Printer={id:string;model:string};
const icons=[Drill,Layers,Waypoints,Flame,Wind,Brush,Droplet,Package,Cog];
type MapFile={version:number;categories:Record<string,string>;common:string[];families:Record<string,Record<string,string>>;models:Record<string,Record<string,{asin:string;source:string}>>};
async function read<T,>(path:string):Promise<T>{const r=await fetch(path,{cache:"no-cache"});if(!r.ok)throw Error();return r.json();}
async function load(){
  const [printers,cfg]=await Promise.all([read<Printer[]>("/profiles/index.json"),loadShopConfig()]);
  const map=await read<MapFile>(cfg.partsCatalogExternal?dataUrl("printer-parts.json"):"/parts-guide.json");
  const record=(v:unknown)=>v!==null&&typeof v==="object"&&!Array.isArray(v);
  if(map?.version!==1||!record(map.categories)||!Array.isArray(map.common)||!record(map.families)||!record(map.models)
    ||!Array.isArray(printers)||!printers.every(p=>p&&typeof p.id==="string"&&typeof p.model==="string")
    ||!map.common.every(k=>typeof k==="string"&&typeof map.categories[k]==="string")
    ||!Object.values(map.families).every(f=>record(f)&&Object.values(f).every(q=>typeof q==="string"))
    ||!Object.values(map.models).every(m=>record(m)&&Object.values(m).every(e=>record(e)&&typeof e?.asin==="string"&&typeof e?.source==="string")))throw Error();
  return {printers,cfg,map};
}
let cache:ReturnType<typeof load>|undefined;
export function PrinterParts({target,notes}:{target?:string;notes?:BuyingNotes}){
  const t=partsCopy[useLang()], [data,setData]=useState<Awaited<ReturnType<typeof load>>>(),[failed,setFailed]=useState(false);
  const [selected,setSelected]=useState(()=>new URLSearchParams(location.search).get("printer")||"flashforge-creator-5-pro");
  useEffect(()=>{let alive=true; (cache??=load()).then(d=>{if(alive)setData(d)}).catch(()=>{cache=undefined;if(alive)setFailed(true)});return()=>{alive=false}},[]);
  const p=data?.printers.find(i=>target?i.model===target:i.id===selected);
  const tag=(target?data?.cfg.amazonPartsReportTag:data?.cfg.amazonPartsPageTag)||data?.cfg.amazonTag;
  const usable=!!tag&&/^[A-Za-z0-9-]+-\d+$/.test(tag);
  const family=p&&data?Object.entries(data.map.families).filter(([key])=>p.id===key||p.id.startsWith(key+"-")).sort(([a],[b])=>b.length-a.length)[0]?.[1]||{}:{};
  const ids=data?[...new Set([...data.map.common,...Object.keys(family)])]:[];
  if(target&&(!data||data.cfg.partsReportEnabled===false||!usable||!p))return null;
  const inner=<>
    {!target&&<label className="my-4 grid gap-1 font-medium">{t[1]}<select className="w-full rounded border bg-background p-2" value={selected} onChange={e=>setSelected(e.target.value)}>{data?.printers.map(i=><option key={i.id} value={i.id}>{i.model}</option>)}</select></label>}
    <p className="mt-2 text-sm">{t[5]}</p>
    <p className="my-2 text-sm text-muted-foreground">{t[4]}</p>
    {(failed||(data&&(!p||!usable)))&&<p>{t[16]}</p>}
    {notes&&(!p||!usable)&&<dl className="mt-4 grid gap-3 sm:grid-cols-2">{categoryIds.map((id,idx)=><div key={id} className="rounded-lg border p-3"><dt className="font-semibold">{t[7+idx]}</dt><dd data-buying-note={id} className="mt-1 text-sm">{notes[id]}</dd></div>)}</dl>}
    {p&&data&&usable&&<ul className="grid gap-3 sm:grid-cols-2">{ids.map(id=>{
      const idx=categoryIds.findIndex(k=>k===id);if(idx<0)return null;const Icon=icons[idx];
      const exact=data.map.models[p.id]?.[id];
      const verified=!!exact&&/^[A-Z0-9]{10}$/.test(exact.asin)&&/^https:\/\/[^/]+\/\S+/.test(exact.source);
      const url=new URL(verified?`https://www.amazon.com/dp/${exact.asin}`:"https://www.amazon.com/s");
      if(!verified)url.searchParams.set("k",`${p.model} ${family[id]||data.map.categories[id]}`);
      url.searchParams.set("tag",tag!);
      return <li key={id} className="rounded-lg border p-3"><Icon aria-hidden className="mr-2 inline h-4 w-4 text-primary"/><span className="font-semibold">{t[7+idx]}</span>{notes?<p data-buying-note={id} className="my-2 text-sm">{notes[categoryIds[idx]]}</p>:<br/>}{verified?<a href={exact.source} className="text-xs underline" target="_blank" rel="noopener noreferrer">{t[6]}</a>:<span className="text-xs">{t[2]}</span>}<br/><a className="text-sm text-primary underline" href={url.href} rel="sponsored nofollow noopener" target="_blank">{t[3]}</a></li>;
    })}</ul>}
  </>;
  return target?<details className="mt-4 border-t pt-3" translate="no" data-testid="report-parts"><summary className="cursor-pointer font-semibold">{t[0]} · {target}</summary>{inner}</details>:<section translate="no" data-testid="page-parts"><Wrench aria-hidden className="mb-3 text-primary"/><h1 className="text-2xl font-bold">{t[0]}</h1>{inner}</section>;
}

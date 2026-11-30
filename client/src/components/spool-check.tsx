import {useState} from "react";
import {Link} from "wouter";
import {useLang} from "@/lib/i18n";
import type {Analysis} from "@/engine/types";

const copy = {
  en:["Is my spool enough?","Original slice estimate. Weigh filament without the empty spool; re-slice for the final amount.","Remaining (g)","Meets estimate","Short by","No complete gram estimate in this file. Slice the project to check.","Compare filament prices","Slot"],
  es:["¿Me alcanza la bobina?","Estimación del laminado original. Pesa el filamento sin la bobina vacía y vuelve a laminar para obtener la cantidad final.","Disponible (g)","Cubre la estimación","Faltan","El archivo no contiene una estimación completa en gramos. Lamina el proyecto para comprobarlo.","Comparar precios de filamento","Ranura"],
  de:["Reicht meine Spule?","Schätzung aus dem ursprünglichen Slicing. Wiegen Sie das Filament ohne Leerspule. Slicen Sie für die endgültige Menge erneut.","Restmenge (g)","Deckt die Schätzung","Fehlmenge","Keine vollständige Schätzung in Gramm in dieser Datei. Slicen Sie das Projekt zur Prüfung.","Filamentpreise vergleichen","Slot"],
  fr:["Ma bobine suffit-elle ?","Estimation du tranchage d’origine. Pesez le filament sans la bobine vide et retranchez le projet pour connaître la quantité finale.","Reste (g)","Estimation couverte","Il manque","Ce fichier ne contient pas d’estimation complète en grammes. Tranchez le projet pour vérifier.","Comparer les prix du filament","Emplacement"],
};
export function SpoolCheck({a,map,pauses}:{a:Analysis;map:number[];pauses:boolean}){
  const lang=useLang(), t=copy[lang], [left,setLeft]=useState<Record<string,string>>({});
  const used=a.filaments.filter(f=>f.used && map[f.index-1]>0);
  const known=used.length>0 && used.every(f=>a.sourceGrams?.[f.index]!=null);
  const groups = new Map<number,typeof used>();
  for(const f of used){const k=pauses?f.index:map[f.index-1];groups.set(k,[...(groups.get(k)||[]),f]);}
  return <details data-testid="spool-check" translate="no" className="my-3 rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-medium">{t[0]}</summary>
    <p className="my-2">{known?t[1]:t[5]}</p>
    {known && [...groups.values()].map(fs=>{
      const id=fs.map(f=>f.index).join("-"), need=fs.reduce((v,f)=>v+a.sourceGrams![f.index],0);
      const n=Number(left[id]), valid=!!left[id]?.trim() && Number.isFinite(n)&&n>=0;
      return <div key={id} className="my-2 flex flex-wrap items-center gap-2"><label>
        {t[7]} {map[fs[0].index-1]} · {fs.map(f=>`#${f.index} ${f.type}`).join(" + ")} · {Number(need.toFixed(2)).toLocaleString(lang)} g · {t[2]}{" "}
        <input type="number" min="0" step="any" className="w-20 rounded border bg-background p-1" value={left[id]??""} onChange={e=>setLeft({...left,[id]:e.target.value})}/>
      </label>{valid && <output>{n+0.000001>=need?t[3]:`${t[4]} ${Number((need-n).toFixed(2)).toLocaleString(lang)} g`}</output>}
      <Link className="text-primary underline" href={`/filament?pack=single&f=${encodeURIComponent(fs[0].type)}`}>{t[6]}</Link></div>;
    })}
  </details>;
}

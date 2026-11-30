import {SiteFooter,SiteHeader} from "@/components/site-chrome";
import {PrinterParts} from "@/components/printer-parts";
import {partsCopy} from "@/lib/parts-copy";
import {useLang} from "@/lib/i18n";
import {usePageMeta} from "@/lib/seo";
export default function Parts(){
  const t=partsCopy[useLang()];usePageMeta(`${t[0]} | FilaShift`,t[5]);
  return <div className="flex min-h-screen flex-col"><SiteHeader/><main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10"><PrinterParts/></main><SiteFooter/></div>;
}

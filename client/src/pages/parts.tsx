import {SiteFooter,SiteHeader} from "@/components/site-chrome";
import {PrinterParts} from "@/components/printer-parts";
import {partsCopy} from "@/lib/parts-copy";
import {useLang} from "@/lib/i18n";
import {usePageMeta,useIndexBreadcrumb} from "@/lib/seo";
import {partsEditorial} from "@/lib/parts-editorial";
export default function Parts(){
  const lang=useLang(), copy=partsEditorial[lang];
  usePageMeta(copy.title,copy.description);
  useIndexBreadcrumb("/parts",partsCopy[lang][0],lang);
  return <div className="flex min-h-screen flex-col"><SiteHeader/><main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10"><PrinterParts notes={copy.notes}/></main><SiteFooter/></div>;
}

import { ExternalLink } from "lucide-react";
import { useT } from "@/lib/i18n";

export function PolymakerStoreLink() {
  const T = useT();
  return <a href="https://shop.polymaker.com/FILASHIFT" target="_blank" rel="sponsored noopener noreferrer"
    className="inline-flex items-center gap-1 text-sm text-primary underline" data-testid="link-polymaker-store">
    {T("Shop Polymaker, code FILASHIFT (affiliate link)")} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
  </a>;
}

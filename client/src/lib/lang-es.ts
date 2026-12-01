// es language chunk: dictionary, UI patterns and conversion report rules, loaded on demand by i18n.loadLang().
import { installLang } from "./i18n";
import "./search-copy-es";
import dict from "./es.json";
import { REPORT_ES } from "./report-es";
import "./es-patterns";

installLang("es", dict as Record<string, string>, REPORT_ES);

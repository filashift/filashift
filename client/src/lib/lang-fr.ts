// fr language chunk: dictionary, UI patterns and conversion report rules, loaded on demand by i18n.loadLang().
import { installLang } from "./i18n";
import "./search-copy-fr";
import dict from "./fr.json";
import { REPORT_FR } from "./report-fr";
import "./fr-patterns";

installLang("fr", dict as Record<string, string>, REPORT_FR);

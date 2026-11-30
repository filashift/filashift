// de language chunk: dictionary, UI patterns and conversion report rules, loaded on demand by i18n.loadLang().
import { installLang } from "./i18n";
import dict from "./de.json";
import { REPORT_DE } from "./report-de";
import "./de-patterns";

installLang("de", dict as Record<string, string>, REPORT_DE);

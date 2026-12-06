/**
 * On-screen language. Default locale comes from config "locale" ("id" = Bahasa Indonesia).
 * A project can override it with "locale" in edit.json. Tekken terms/mechanics stay in English in every locale;
 * only the surrounding text (definitions, chip labels, companion files) is translated.
 */
import { config } from './paths.js';

const STRINGS = {
  en: {
    'note.tip': 'Tip', 'note.info': 'Info', 'note.warning': 'Careful', 'note.fact': 'Did you know',
    'note.question': 'Question', 'note.correction': 'Correction',
    'framedata.chip': 'Frame Data', related: 'Related', intro: 'Intro', 'clip.chip': 'Clip', 'clip.credit': 'Video: tekkendocs.com',
    'terms.title': 'Terms explained in this video',
  },
  id: {
    'note.tip': 'Tips', 'note.info': 'Info', 'note.warning': 'Hati-hati', 'note.fact': 'Tahukah kamu',
    'note.question': 'Pertanyaan', 'note.correction': 'Koreksi',
    'framedata.chip': 'Frame Data', related: 'Terkait', intro: 'Intro', 'clip.chip': 'Klip', 'clip.credit': 'Video: tekkendocs.com',
    'terms.title': 'Istilah yang dijelaskan di video ini',
  },
};

let current = null;

export function locale() { return current || config().locale || 'id'; }
export function setLocale(l) { current = l || null; }

/** UI string for the current locale, falling back to English, then to the fallback argument. */
export function t(key, fallback) {
  return STRINGS[locale()]?.[key] ?? STRINGS.en[key] ?? fallback ?? key;
}

/** A localized glossary field, e.g. localized(term, 'short') -> term.i18n.id.short, else term.short. */
export function localized(obj, field) {
  if (!obj) return undefined;
  return obj.i18n?.[locale()]?.[field] ?? obj[field];
}

export const LOCALES = Object.keys(STRINGS);

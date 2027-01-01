import de from "../messages/de.json";
import en from "../messages/en.json";
import es from "../messages/es.json";
import fr from "../messages/fr.json";
import id from "../messages/id.json";
import it from "../messages/it.json";
import ja from "../messages/ja.json";
import pt from "../messages/pt.json";
import zhHans from "../messages/zh-Hans.json";

/** Supported locales. English is the source language and fallback. */
export const locales = [
  "en",
  "pt",
  "es",
  "de",
  "fr",
  "it",
  "ja",
  "zh-Hans",
  "id",
] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Each language's name in that language, for language pickers. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  pt: "Português",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  it: "Italiano",
  ja: "日本語",
  "zh-Hans": "简体中文",
  id: "Bahasa Indonesia",
};

/** Message shape, taken from the English source file. */
export type Messages = typeof en;

export const messages: Record<Locale, Messages> = {
  en,
  pt,
  es,
  de,
  fr,
  it,
  ja,
  "zh-Hans": zhHans,
  id,
};

export function isLocale(value: unknown): value is Locale {
  return (locales as readonly unknown[]).includes(value);
}

/**
 * Picks the best supported locale for a list of BCP 47 tags in preference order,
 * e.g. from the device settings or Accept-Language ("pt-BR" -> "pt", "zh-CN" -> "zh-Hans").
 */
export function matchLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const lower = tag.toLowerCase();
    const exact = locales.find((l) => l.toLowerCase() === lower);
    if (exact) return exact;

    const [language, ...rest] = lower.split("-");
    if (language === "zh") {
      // Only Simplified Chinese is supported so far.
      const traditional = rest.some((p) =>
        ["hant", "tw", "hk", "mo"].includes(p),
      );
      if (!traditional) return "zh-Hans";
      continue;
    }
    // Indonesian used to be "in"; Malay ("ms") isn't treated as Indonesian.
    const base = language === "in" ? "id" : language;
    const match = locales.find((l) => l === base);
    if (match) return match;
  }
  return defaultLocale;
}

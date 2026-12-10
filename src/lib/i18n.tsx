import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DYNAMIC_PHRASE_MAP,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type LanguageCode,
  type LanguageOption,
  type TranslationKey,
} from "./translations";

export { SUPPORTED_LANGUAGES, type LanguageCode, type LanguageOption, type TranslationKey };

const STORAGE_KEY = "briefready_language_v1";

function isValidLanguage(value: unknown): value is LanguageCode {
  return (
    value === "en" ||
    value === "hinglish" ||
    value === "de" ||
    value === "ru" ||
    value === "hi"
  );
}

function loadSavedLanguage(): LanguageCode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (isValidLanguage(raw)) return raw;
  } catch {
    // ignore storage access errors
  }
  return "en";
}

interface I18nContextValue {
  language: LanguageCode;
  currentLanguageOption: LanguageOption;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  translatePhrase: (phrase: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => loadSavedLanguage());

  const setLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const currentLanguageOption = useMemo(
    () =>
      SUPPORTED_LANGUAGES.find((item) => item.code === language) ??
      SUPPORTED_LANGUAGES[0],
    [language]
  );

  useEffect(() => {
    document.documentElement.lang = currentLanguageOption.htmlLang;
  }, [currentLanguageOption.htmlLang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>): string => {
      const dict = TRANSLATIONS[language] ?? TRANSLATIONS.en;
      let text: string = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars) {
        for (const [varKey, varVal] of Object.entries(vars)) {
          text = text.replace(new RegExp(`\\{${varKey}\\}`, "g"), String(varVal));
        }
      }
      return text;
    },
    [language]
  );

  const translatePhrase = useCallback(
    (phrase: string): string => {
      if (language === "en") return phrase;
      const map = DYNAMIC_PHRASE_MAP[language];
      return map[phrase] ?? phrase;
    },
    [language]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      currentLanguageOption,
      setLanguage,
      t,
      translatePhrase,
    }),
    [language, currentLanguageOption, setLanguage, t, translatePhrase]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside an I18nProvider");
  }
  return ctx;
}

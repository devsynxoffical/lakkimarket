import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type AdminLang,
  translateStatusLabel,
  translateUiText,
} from '../lib/i18n';

export type AdminTheme = 'light' | 'dark';

interface PreferencesContextValue {
  theme: AdminTheme;
  lang: AdminLang;
  isDark: boolean;
  isUrdu: boolean;
  toggleTheme: () => void;
  toggleLang: () => void;
  setTheme: (theme: AdminTheme) => void;
  setLang: (lang: AdminLang) => void;
  t: (text: string) => string;
  tStatus: (status: string) => string;
}

const THEME_STORAGE_KEY = 'lakki_admin_theme';
const LANG_STORAGE_KEY = 'lakki_admin_lang';

const PreferencesContext = createContext<PreferencesContextValue>({
  theme: 'light',
  lang: 'en',
  isDark: false,
  isUrdu: false,
  toggleTheme: () => {},
  toggleLang: () => {},
  setTheme: () => {},
  setLang: () => {},
  t: (text) => text,
  tStatus: (s) => s,
});

function readStoredTheme(): AdminTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function readStoredLang(): AdminLang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ur' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function isProtectedContent(node: Node | null): boolean {
  let el: HTMLElement | null =
    node instanceof HTMLElement ? node : node?.parentElement ?? null;
  while (el) {
    if (el.dataset?.noTranslate === 'true') return true;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE') {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<AdminTheme>(readStoredTheme);
  const [lang, setLangState] = useState<AdminLang>(readStoredLang);

  const setTheme = useCallback((next: AdminTheme) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setLang = useCallback((next: AdminLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ur' ? 'en' : 'ur');
  }, [lang, setLang]);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Apply lang & RTL/LTR direction on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  // Safe dictionary-only DOM translator for static Admin UI strings across all pages.
  // Never touches elements marked with data-no-translate="true" (posted ads, descriptions, sellers, etc.)
  useEffect(() => {
    const rootEl = document.getElementById('root');
    if (!rootEl) return;

    const originalTextNodes = new Map<Text, string>();
    const originalPlaceholders = new Map<HTMLElement, string>();
    const originalTitles = new Map<HTMLElement, string>();

    const translateTree = (container: Node) => {
      if (lang !== 'ur') return;
      if (isProtectedContent(container)) return;

      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      );

      let current: Node | null = walker.currentNode;
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          const textNode = current as Text;
          if (!isProtectedContent(textNode)) {
            const val = textNode.nodeValue ?? '';
            const translated = translateUiText(val, 'ur');
            if (translated !== val) {
              if (!originalTextNodes.has(textNode)) {
                originalTextNodes.set(textNode, val);
              }
              textNode.nodeValue = translated;
            }
          }
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          const el = current as HTMLElement;
          if (!isProtectedContent(el)) {
            const ph = el.getAttribute('placeholder');
            if (ph) {
              const tPh = translateUiText(ph, 'ur');
              if (tPh !== ph) {
                if (!originalPlaceholders.has(el)) {
                  originalPlaceholders.set(el, ph);
                }
                el.setAttribute('placeholder', tPh);
              }
            }
            const titleAttr = el.getAttribute('title');
            if (titleAttr) {
              const tTitle = translateUiText(titleAttr, 'ur');
              if (tTitle !== titleAttr) {
                if (!originalTitles.has(el)) {
                  originalTitles.set(el, titleAttr);
                }
                el.setAttribute('title', tTitle);
              }
            }
          }
        }
        current = walker.nextNode();
      }
    };

    if (lang === 'ur') {
      translateTree(rootEl);

      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'childList') {
            m.addedNodes.forEach((node) => translateTree(node));
          } else if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
            const textNode = m.target as Text;
            if (!isProtectedContent(textNode)) {
              const val = textNode.nodeValue ?? '';
              const translated = translateUiText(val, 'ur');
              if (translated !== val) {
                if (!originalTextNodes.has(textNode)) {
                  originalTextNodes.set(textNode, val);
                }
                textNode.nodeValue = translated;
              }
            }
          }
        }
      });

      observer.observe(rootEl, {
        childList: true,
        subtree: true,
        characterData: true,
      });

      return () => {
        observer.disconnect();
        originalTextNodes.forEach((orig, node) => {
          if (node.isConnected) node.nodeValue = orig;
        });
        originalPlaceholders.forEach((orig, el) => {
          if (el.isConnected) el.setAttribute('placeholder', orig);
        });
        originalTitles.forEach((orig, el) => {
          if (el.isConnected) el.setAttribute('title', orig);
        });
      };
    }

    return undefined;
  }, [lang]);

  const t = useCallback(
    (text: string) => translateUiText(text, lang),
    [lang],
  );

  const tStatus = useCallback(
    (status: string) => translateStatusLabel(status, lang),
    [lang],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      lang,
      isDark: theme === 'dark',
      isUrdu: lang === 'ur',
      toggleTheme,
      toggleLang,
      setTheme,
      setLang,
      t,
      tStatus,
    }),
    [theme, lang, toggleTheme, toggleLang, setTheme, setLang, t, tStatus],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}

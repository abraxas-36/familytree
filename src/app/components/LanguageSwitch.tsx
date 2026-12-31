import { useSyncExternalStore } from 'react';
import { chooseLanguage, currentLanguage, type Language, onLanguage, t } from '@/utils/language';

const LANGUAGES: [Language, string][] = [['en', 'English'], ['de', 'Deutsch']];

/** The chosen language. Whatever uses it is drawn again when that changes, with everything inside it. */
export const useLanguage = () => useSyncExternalStore(onLanguage, currentLanguage, () => 'en' as const);

export default function LanguageSwitch() {
  const language = useLanguage();
  return (
    <div className="language" role="group" aria-label={t('Language')}>
      {LANGUAGES.map(([code, name]) => (
        <button key={code} lang={code} aria-label={name} title={name} aria-pressed={code === language} onClick={() => chooseLanguage(code)}>{code.toUpperCase()}</button>
      ))}
    </div>
  );
}

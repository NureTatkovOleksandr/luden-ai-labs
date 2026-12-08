import type { Language } from '@shared/lib/i18n';
import { useAppSelector, useAppDispatch } from '@shared/store/hooks';
import { setLanguage as setLanguageAction } from '@features/Language/model/languageSlice';

export function useLanguageContext() {
  const dispatch = useAppDispatch();
  const language = useAppSelector(state => state.language.language as Language);
  const setLanguage = (lang: Language) => dispatch(setLanguageAction(lang));
  const toggleLanguage = () => dispatch(setLanguageAction(language === 'en' ? 'uk' : 'en'));
  return { language, setLanguage, toggleLanguage };
}

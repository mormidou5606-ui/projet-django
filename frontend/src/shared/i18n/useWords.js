import { useLang } from './i18n.jsx'
export function useWords() {
  const { lang } = useLang()
  return (fr, ar, en) => ({ fr, ar, en })[lang]
}

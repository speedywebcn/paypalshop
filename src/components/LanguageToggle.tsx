import { useI18n } from "../i18n/I18nProvider";

export function LanguageToggle() {
  const { locale, toggleLocale, t } = useI18n();
  return (
    <button
      type="button"
      className="lang-toggle"
      onClick={toggleLocale}
      aria-label={locale === "en" ? "Switch to Chinese" : "切换到英文"}
      title={locale === "en" ? "中文" : "English"}
    >
      {locale === "en" ? t("lang.switchToZh") : t("lang.switchToEn")}
    </button>
  );
}

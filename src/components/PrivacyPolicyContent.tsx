import React from 'react';
import { ShieldCheck, Cloud, HardDrive, Mail, Trash2 } from 'lucide-react';
import type { AppLanguage } from '../utils/i18nEngine';

export const PRIVACY_POLICY_SUPPORT_EMAIL = 'support@takvin.app';
export const PRIVACY_POLICY_LAST_UPDATED_FA = 'نسخه ۱.۰ — ۱۴۰۵';

export interface PrivacyPolicySectionItem {
  readonly id: string;
  readonly titleFa: string;
  readonly titleEn: string;
  readonly bodyFa: string;
  readonly bodyEn: string;
  readonly icon: 'offline' | 'cloud' | 'third_party' | 'control' | 'support';
}

export const PRIVACY_POLICY_SECTIONS: readonly PrivacyPolicySectionItem[] = Object.freeze([
  Object.freeze({
    id: 'local_offline',
    titleFa: '۱. ذخیره‌سازی آفلاین روی دستگاه شما',
    titleEn: '1. Offline-First Local Storage',
    bodyFa:
      'پیشرفت سیاره، ساختمان‌ها، قهرمانان و تنظیمات بازی به‌صورت پیش‌فرض و کاملاً آفلاین در حافظه محلی دستگاه شما (localStorage و IndexedDB) ذخیره می‌شود تا بدون اینترنت نیز همیشه در دسترس باشد.',
    bodyEn:
      'Your planet progress, buildings, heroes, and preferences are stored locally on your device (localStorage & IndexedDB) by default so you can always play offline.',
    icon: 'offline',
  }),
  Object.freeze({
    id: 'optional_cloud',
    titleFa: '۲. اختیاری بودن همگام‌سازی ابری',
    titleEn: '2. Optional Cloud Sync',
    bodyFa:
      'ورود با حساب کاربری (ایمیل یا گوگل) و پشتیبان‌گیری ابری کاملاً اختیاری است. تنها در صورت ورود داوطلبانه، شناسه حساب و نسخه ذخیره بازی جهت همگام‌سازی بین دستگاه‌ها روی سرور امن ذخیره می‌شود.',
    bodyEn:
      'Signing in (email or Google) and cloud backup are completely optional. Only when you sign in voluntarily are your account ID and save snapshot synced across devices.',
    icon: 'cloud',
  }),
  Object.freeze({
    id: 'no_data_sale',
    titleFa: '۳. عدم فروش داده به اشخاص ثالث',
    titleEn: '3. No Data Sale to Third Parties',
    bodyFa:
      '«تکوین: معمار سیارات» هیچ‌گونه داده شخصی، فهرست مخاطبین یا موقعیت مکانی شما را جمع‌آوری نمی‌کند و هیچ داده‌ای را به اشخاص ثالث، شبکه‌های تبلیغاتی یا دلالان داده نمی‌فروشد.',
    bodyEn:
      'Takvin: Architect of Planets does not collect contacts or location data, and never sells or shares your personal data with third parties or data brokers.',
    icon: 'third_party',
  }),
  Object.freeze({
    id: 'user_control',
    titleFa: '۴. اختیار کامل پاک‌سازی داده‌ها',
    titleEn: '4. Full Data Cleanup Control',
    bodyFa:
      'شما در هر لحظه می‌توانید از بخش تنظیمات، «کش موقت» را بدون آسیب به پیشرفت بازی پاک کنید یا با تأیید دومرحله‌ای، کل سیو فعال را بازنشانی نمایید.',
    bodyEn:
      'At any time in Settings, you may clear temporary caches without affecting your progress, or perform a full save reset with two-step confirmation.',
    icon: 'control',
  }),
  Object.freeze({
    id: 'support',
    titleFa: '۵. راه ارتباطی پشتیبانی',
    titleEn: '5. Support Contact',
    bodyFa: `برای پرسش‌های مرتبط با حریم خصوصی، درخواست حذف حساب یا گزارش مشکل، از طریق ایمیل پشتیبانی ${PRIVACY_POLICY_SUPPORT_EMAIL} با تیم «تکوین» در ارتباط باشید.`,
    bodyEn: `For privacy questions, account deletion requests, or support, contact the Takvin team at ${PRIVACY_POLICY_SUPPORT_EMAIL}.`,
    icon: 'support',
  }),
]);

export interface PrivacyPolicyContentProps {
  language?: AppLanguage;
}

export const PrivacyPolicyContent: React.FC<PrivacyPolicyContentProps> = ({
  language = 'fa',
}) => {
  const isEn = language === 'en';

  const renderIcon = (icon: PrivacyPolicySectionItem['icon']) => {
    switch (icon) {
      case 'offline':
        return <HardDrive className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />;
      case 'cloud':
        return <Cloud className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />;
      case 'third_party':
        return <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />;
      case 'control':
        return <Trash2 className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />;
      case 'support':
        return <Mail className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />;
    }
  };

  return (
    <section
      dir={isEn ? 'ltr' : 'rtl'}
      aria-label={isEn ? 'Privacy Policy' : 'سیاست حریم خصوصی'}
      className="rounded-2xl border border-emerald-400/35 bg-slate-900/85 p-3.5 sm:p-4 space-y-3 text-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-5 w-5 text-emerald-300 shrink-0" aria-hidden="true" />
          <h3 className="text-sm sm:text-base font-extrabold text-emerald-200 truncate">
            {isEn ? 'Privacy Policy' : 'سیاست حریم خصوصی (Privacy Policy)'}
          </h3>
        </div>
        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
          {isEn ? 'v1.0 — CafeBazaar Ready' : PRIVACY_POLICY_LAST_UPDATED_FA}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {isEn
          ? 'We respect your privacy. This policy explains clearly how Takvin: Architect of Planets handles local saves and optional cloud features.'
          : 'احترام به حریم خصوصی بازیکنان اصل بنیادین «تکوین: معمار سیارات» است. در ادامه به زبان ساده توضیح می‌دهیم داده‌های بازی چگونه نگهداری می‌شوند:'}
      </p>

      <div className="space-y-2">
        {PRIVACY_POLICY_SECTIONS.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-white/10 bg-slate-950/75 p-3 space-y-1"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-100">
              {renderIcon(item.icon)}
              <span>{isEn ? item.titleEn : item.titleFa}</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-slate-300">
              {isEn ? item.bodyEn : item.bodyFa}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};

export default PrivacyPolicyContent;

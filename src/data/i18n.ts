export type Locale = 'en' | 'fa';

export type NavSectionId =
  | 'overview'
  | 'architecture'
  | 'erd'
  | 'api'
  | 'risk'
  | 'repetition'
  | 'performance'
  | 'security'
  | 'tooling';

export interface NavItem {
  readonly id: NavSectionId;
  readonly labelEn: string;
  readonly labelFa: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', labelEn: 'Overview & Phases', labelFa: 'نمای کلی و فازها' },
  { id: 'architecture', labelEn: 'Architecture Diagrams', labelFa: 'نمودارهای معماری' },
  { id: 'erd', labelEn: 'ERD & Data Model', labelFa: 'مدل داده و ERD' },
  { id: 'api', labelEn: 'API Surface Matrix', labelFa: 'ماتریس APIها' },
  { id: 'risk', labelEn: 'Risk Scoring Lab', labelFa: 'آزمایشگاه امتیاز ریسک' },
  { id: 'repetition', labelEn: 'Repetition Control', labelFa: 'کنترل تکرار سوالات' },
  { id: 'performance', labelEn: 'Performance Budget', labelFa: 'بودجه کارایی' },
  { id: 'security', labelEn: 'Threat Model & Honesty', labelFa: 'مدل تهدید و شفافیت' },
  { id: 'tooling', labelEn: 'Structure, Tooling & CI', labelFa: 'ساختار، ابزار و CI' },
];

export interface CopyBundle {
  readonly brand: string;
  readonly exportDocs: string;
  readonly exportedNotice: string;
  readonly phaseKicker: string;
  readonly heroTitle: string;
  readonly heroSubtitle: string;
  readonly decisionTitle: string;
  readonly decisionBody: string;
  readonly roadmapTitle: string;
  readonly assumptionsTitle: string;
  readonly honestyTitle: string;
  readonly toggleDirLabel: string;
  readonly awaitingContinue: string;
  readonly estimatedTag: string;
  readonly searchPlaceholder: string;
  readonly allSurfaces: string;
  readonly menuLabel: string;
  readonly closeMenu: string;
}

export const COPY: Record<Locale, CopyBundle> = {
  en: {
    brand: 'Lexicon Assess',
    exportDocs: 'Export Summary',
    exportedNotice: 'Phase 0 architecture summary copied to clipboard.',
    phaseKicker: 'Phase 0 · Architecture Specification · Ready for Review',
    heroTitle: 'English Language Exam Platform Blueprint',
    heroSubtitle:
      'Production-grade modular monolith engineered for 500–800 concurrent browser exam-takers on a single 4 vCPU / 8 GB NVMe node, zero camera/mic permissions, strict RTL/LTR support, and human-reviewed signal-based integrity.',
    decisionTitle: 'Primary Architectural Decision & Trade-Off',
    decisionBody:
      'We adopt a Modular Monolith split into three runtime entry points (Exam API, Admin API, Telemetry Ingest) plus BullMQ Workers over one PostgreSQL cluster (PgBouncer transaction mode), Redis, and MinIO. This eliminates microservice latency and operational weight on a 4 vCPU host while preserving strict module boundaries, least-privilege PostgreSQL roles, Row-Level Security, and a drop-in Rust rewrite path for Telemetry Ingest and Similarity.',
    roadmapTitle: 'Delivery Roadmap (Phase 0 → Phase 7)',
    assumptionsTitle: 'Explicit Assumptions',
    honestyTitle: 'Browser Feasibility & Honesty Disclosures',
    toggleDirLabel: 'فارسی (RTL)',
    awaitingContinue: 'Phase 0 complete — awaiting your "continue" to begin Phase 1.',
    estimatedTag: 'Estimated · Pending k6 Phase 7',
    searchPlaceholder: 'Filter endpoints, tables, or paths...',
    allSurfaces: 'All Surfaces',
    menuLabel: 'Open navigation',
    closeMenu: 'Close navigation',
  },
  fa: {
    brand: 'لکسیکون اسس',
    exportDocs: 'دریافت خلاصه',
    exportedNotice: 'خلاصه معماری فاز صفر در کلیپ‌بورد کپی شد.',
    phaseKicker: 'فاز صفر · سند معماری · آماده بازبینی',
    heroTitle: 'طرح معماری پلتفرم آزمون زبان انگلیسی',
    heroSubtitle:
      'مونولیت ماژولار در مقیاس عملیاتی برای ۵۰۰ تا ۸۰۰ داوطلب همزمان روی یک سرور ۴ هسته‌ای و ۸ گیگابایت رم، بدون نیاز به دوربین یا میکروفون، با پشتیبانی کامل راست‌به‌چپ و بررسی انسانی تخلفات.',
    decisionTitle: 'تصمیم معماری اصلی و موازنه‌ها',
    decisionBody:
      'معماری مونولیت ماژولار با سه نقطه ورود مستقل (API آزمون، API مدیریت، و ورودی تله‌متری) به‌همراه کارگرهای BullMQ روی یک خوشه PostgreSQL (با PgBouncer)، Redis و MinIO انتخاب شده است. این انتخاب پیچیدگی میکروسرویس را حذف می‌کند و هم‌زمان جداسازی نقش‌های دیتابیس، RLS و مسیر جایگزینی با Rust برای تله‌متری را حفظ می‌کند.',
    roadmapTitle: 'نقشه راه تحویل (فاز ۰ تا ۷)',
    assumptionsTitle: 'فرضیات صریح پروژه',
    honestyTitle: 'شفافیت فنی و محدودیت‌های مرورگر',
    toggleDirLabel: 'English (LTR)',
    awaitingContinue: 'فاز صفر تکمیل شد — منتظر دستور «continue» شما برای شروع فاز ۱.',
    estimatedTag: 'تخمینی · در انتظار آزمون بار k6',
    searchPlaceholder: 'جستجو در اندپوینت‌ها، جدول‌ها یا مسیرها...',
    allSurfaces: 'همه سرویس‌ها',
    menuLabel: 'باز کردن منو',
    closeMenu: 'بستن منو',
  },
};

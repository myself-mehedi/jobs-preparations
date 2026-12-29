import { Batch, DiagnosticGuide, ExamSubject } from '../types/portal';

export const DEFAULT_BATCHES: Batch[] = [
  {
    batchId: 'bbs-sa-jsa-2027',
    name: 'BBS SA / JSA 2026–2027 Intensive',
    code: 'BBS-G13-27',
    examDate: '2027-02-25',
    description:
      'Bangladesh Bureau of Statistics Grade-13 Statistical Assistant (24 posts) & Junior Statistical Assistant (45 posts) under Memo 52.01.0000.000.104.11.0013.26.5108.',
    totalMarks: 80,
    passMark: 40,
    safeMeritMark: 65,
    createdAt: '2026-12-29T06:00:00.000Z',
  },
  {
    batchId: 'govt-grade13-general',
    name: 'PSC & Grade 11–14 Non-Cadre General',
    code: 'PSC-NC-27',
    examDate: '2027-03-20',
    description:
      'General Bangladesh government written & MCQ screening batch for Statistics, Economics, and Mathematics graduates.',
    totalMarks: 100,
    passMark: 50,
    safeMeritMark: 78,
    createdAt: '2026-12-29T06:00:00.000Z',
  },
];

export const BBS_CIRCULAR_HIGHLIGHTS = [
  { label: 'Circular Date & Memo', value: '14 Dec 2026 • Memo 52.01.0000.000.104.11.0013.26.5108' },
  { label: 'Target Grade-13 Posts', value: '24 SA + 45 JSA + 4 Editing & Coding (73 of 196 total)' },
  { label: '9th Pay Scale (2026)', value: 'Grade-13: BDT 24,000–58,000 (upgraded from 11,000–26,590)' },
  { label: 'Quota Rule (July 2024)', value: '93% Merit • 5% FF Children • 1% Ethnic • 1% Disabled/3rd Gender' },
  { label: 'Written Exam (Schedule-2)', value: '80 Marks / 90 Min • 40/80 Statutory Pass • 65–72.5/80 Safe Merit' },
  { label: 'Dual-Format Clause 13', value: 'লিখিত (প্রয়োজনে বাছাই পরীক্ষাসহ) — Written + possible 70-Q MCQ' },
];

export const HISTORICAL_WEIGHTAGE_DATA = [
  { exam: '2016 JSA (MCQ)', Bangla: 23.4, English: 23.4, Mathematics: 21.9, 'GK & BBS': 31.3 },
  { exam: '2020 JSA (MCQ)', Bangla: 30.8, English: 27.7, Mathematics: 16.9, 'GK & BBS': 24.6 },
  { exam: '2021 SA (MCQ)', Bangla: 27.9, English: 26.5, Mathematics: 22.1, 'GK & BBS': 23.5 },
  { exam: '2021 JSA (MCQ)', Bangla: 26.0, English: 27.4, Mathematics: 19.2, 'GK & BBS': 27.4 },
  { exam: '2025 Written', Bangla: 25.0, English: 25.0, Mathematics: 25.0, 'GK & BBS': 25.0 },
];

export interface DossierFact {
  id: string;
  category:
    | 'BBS Institutional'
    | 'GDP & Inflation'
    | 'Censuses & Surveys'
    | 'National 2026'
    | 'International & Nobels';
  indicator: string;
  value: string;
  details: string;
  vintage: string;
  highPriority?: boolean;
}

export const BBS_OFFICIAL_DATA_DOSSIER: DossierFact[] = [
  {
    id: 'bbs-law',
    category: 'BBS Institutional',
    indicator: 'Statistics Act, 2013 & National Statistics Day',
    value: '27 February 2013 (Act No. 12)',
    details: 'Sec 6: BBS is the National Statistical Organization (NSO); Sec 7: 1 DG & 1 DDG; Sec 10: Mandatory government use of BBS data.',
    vintage: 'Statutory',
    highPriority: true,
  },
  {
    id: 'bbs-foundation',
    category: 'BBS Institutional',
    indicator: 'BBS Foundation, HQ & Structure',
    value: 'Est. 26 Aug 1974 • 8 Wings • 5 Cells',
    details: 'Under SID, Ministry of Planning. HQ: Parishankhyan Bhaban, E-27/A, Agargaon, Dhaka-1207. Field offices: 8 Div, 64 Dist, 489 Upazila.',
    vintage: 'Dec 2026',
    highPriority: true,
  },
  {
    id: 'bbs-wings',
    category: 'BBS Institutional',
    indicator: '8 Functional Wings of BBS',
    value: 'Agri, Census, Computer, Demography, Nat. Accounting, Industry/Labour, FA&MIS, SSTI',
    details: '5 Cells: SDG Cell (SDG Tracker with a2i), ECDS, Gender, PLS, and PDR. National Accounting Wing compiles GDP & CPI.',
    vintage: 'BBS Directory 2026',
  },
  {
    id: 'bbs-leadership',
    category: 'BBS Institutional',
    indicator: 'BBS & Planning Ministry Leadership',
    value: 'DG: Md. Shamimul Haque • SID Sec: Md. Firoz Sarkar',
    details: 'Finance & Planning Minister: Amir Khosru Mahmud Chowdhury; State Minister for Planning: Md. Zonayed Abdur Rahim Saki. Re-verify 48h pre-exam.',
    vintage: 'Late 2026',
    highPriority: true,
  },
  {
    id: 'gdp-fy26',
    category: 'GDP & Inflation',
    indicator: 'FY2025–26p GDP Growth & Per Capita GNI',
    value: 'GDP Growth 4.14% • Per Capita GNI US$ 3,020',
    details: 'Per Capita GNI BDT 3,68,873 (up from $2,769); Per Capita GDP US$ 2,866 (BDT 3,50,098); Nominal GDP US$ 501.07B (BDT 61.20T). Base Year: 2015–16.',
    vintage: 'BBS 10 June 2026',
    highPriority: true,
  },
  {
    id: 'gdp-sectors',
    category: 'GDP & Inflation',
    indicator: 'Sectoral GDP Share & Growth (FY26p)',
    value: 'Agri share 10.93% • Industry +2.86% • Services +4.59%',
    details: 'FY25 final GDP growth was 3.49%. Secondary FY25 share: Services 51.24%, Industry 37.65%. IIP Base Year: 2015–16=100 (Laspeyres Index).',
    vintage: 'BBS / MCCI Sep 2026',
  },
  {
    id: 'cpi-nov26',
    category: 'GDP & Inflation',
    indicator: 'CPI Point-to-Point Inflation (Base 2021–22=100)',
    value: 'Rural 8.09% • Urban 7.81% (General ~7.97%)',
    details: '12-month moving average (Nov 2025–Oct 2026): 8.66% (CPI Index 146.94). Food 6.44%, Non-Food 9.26%.',
    vintage: 'BBS Nov/Dec 2026',
    highPriority: true,
  },
  {
    id: 'econ-census-2024',
    category: 'Censuses & Surveys',
    indicator: 'Economic Census 2024 (4th Census — Final)',
    value: '1.17 Crore Units (+49.68% vs 2013)',
    details: 'Rural: 73 lakh; Urban: 43 lakh; Total Persons Engaged: 3,06,32,661 (~30.63M). Prior censuses: 1986, 2001/03, 2013. First CAPI economic census.',
    vintage: 'Apr / Jul 2026',
    highPriority: true,
  },
  {
    id: 'phc-2022',
    category: 'Censuses & Surveys',
    indicator: 'Population & Housing Census 2022 (6th Census)',
    value: '16,98,28,911 Final (16.98 Cr)',
    details: 'Prelim: 16,51,58,616; Growth 1.22% prelim / 1.12% intercensal; Density 1,171/sq km; Sex Ratio 96.30; 50 ethnic groups (Chakma #1); Islam 91.04%, Hindu 7.95%.',
    vintage: 'PHC 2022 / Pocketbook 2025',
    highPriority: true,
  },
  {
    id: 'svrs-2023',
    category: 'Censuses & Surveys',
    indicator: 'SVRS 2023 Vital Statistics',
    value: 'Life Expectancy 72.3 yrs • TFR 2.17',
    details: 'Male 70.8y, Female 73.8y. CBR 19.4/1,000; CDR 6.1/1,000; IMR 27/1,000; U5MR 33/1,000; MMR 136/100,000.',
    vintage: 'Pocketbook 2025 (May 2026)',
  },
  {
    id: 'hies-2022',
    category: 'Censuses & Surveys',
    indicator: 'HIES 2022 (17th Round) & Poverty Map 2022',
    value: 'Poverty (UPL) 18.7% • Income Gini 0.499 • Literacy 74.0%',
    details: 'Extreme poverty 5.6%; Consumption Gini 0.334; Highest division: Barishal; Highest district: Madaripur (54.4%) / Dasar upazila (63.2%); Lowest: Noakhali (6.1%). Avg HH Income Tk 32,422, Exp Tk 31,500, Rice 328.9g/day. Uses CAPI & COICOP.',
    vintage: 'Active Baseline 2026',
    highPriority: true,
  },
  {
    id: 'lfs-2024',
    category: 'Censuses & Surveys',
    indicator: 'Labour Force Survey (LFS) 2024 Final',
    value: 'Unemployment 3.66% • 26.2 Lakh Unemployed',
    details: 'Labour force 71.71M (69.09M employed). Urban unemployed 8.2L, Rural 18.0L. Tertiary-educated unemployment: 13.54%. Agriculture employs 44.67%.',
    vintage: 'LFS 2024 (2025/26)',
    highPriority: true,
  },
  {
    id: 'mics-2025',
    category: 'Censuses & Surveys',
    indicator: 'MICS 2025 (BBS & UNICEF, 7th Round)',
    value: 'Stunting 24% • Underweight 23% • Wasting 13%',
    details: 'Covered 62,980 households across 172 indicators (27 SDG indicators). Uses Two-Stage Stratified Cluster Sampling.',
    vintage: 'Jul / Nov 2026',
  },
  {
    id: 'admin-units',
    category: 'Censuses & Surveys',
    indicator: 'Bangladesh Administrative Units & Area',
    value: '8 Div • 64 Dist • 495 Upazilas • 4,577 Unions',
    details: '12 City Corporations, 330 Municipalities. Total Area: 147,570 sq km. Territorial Water: 12 Nautical Miles.',
    vintage: 'Statistical Pocketbook 2025',
  },
  {
    id: 'nat-election-2026',
    category: 'National 2026',
    indicator: '13th National Parliamentary Election',
    value: '12 Feb 2026 • PM Tarique Rahman (Sworn 17 Feb)',
    details: 'BNP formed majority government; Bangladesh Jamaat-e-Islami Ameer Dr. Shafiqur Rahman is Leader of the Opposition.',
    vintage: 'Feb 2026',
    highPriority: true,
  },
  {
    id: 'nat-budget-fy27',
    category: 'National 2026',
    indicator: 'FY2026–27 National Budget (11 June 2026)',
    value: 'BDT 9,38,001 Crore (9.38 Lakh Cr) • 3R Strategy',
    details: 'Revenue 6.95L cr (NBR 6.04L cr); ADP 3.00L cr; Deficit 2.43L cr (3.6% GDP); Targets: 6.5% GDP, 7.5% inflation; Tax-free limit BDT 3.75L; 3R: Recovery & Stabilisation, Restoration, Reconstruction for Acceleration ($1T by 2034).',
    vintage: 'June 2026',
    highPriority: true,
  },
  {
    id: 'nat-mega-2026',
    category: 'National 2026',
    indicator: 'Mega Projects & 9th Pay Scale (2025–2026)',
    value: 'Jamuna Rail Bridge (18 Mar 2025) • Rooppur NPP (17 Nov 2026)',
    details: 'Rooppur Unit-1: first criticality 11 Oct 2026, ~350MW trial grid 17 Nov 2026, BAERA licence 27 Dec 2026. 9th Pay Scale gazetted 19 Sep 2026 (Grade-20 BDT 20,000; Grade-13 BDT 24,000–58,000). Swadhinata Padak 2026: 15 individuals & 5 institutions.',
    vintage: '2025–Dec 2026',
  },
  {
    id: 'intl-unsg-2026',
    category: 'International & Nobels',
    indicator: 'Historic UN Secretary-General Transition',
    value: 'Catherine Pollard (Guyana) — 1st Woman Interim UNSG',
    details: 'Appointed 23 Dec 2026 (serving 1 Jan–28 Feb 2027) after 11 UNSC straw polls deadlocked following António Guterres completing his term on 31 Dec 2026.',
    vintage: '23 Dec 2026',
    highPriority: true,
  },
  {
    id: 'intl-sports-cop',
    category: 'International & Nobels',
    indicator: 'FIFA World Cup 2026 & UN Climate COP30 / COP31',
    value: 'FIFA 2026: Spain 1–0 Argentina • COP31: Antalya, Türkiye',
    details: 'FIFA Final played 19 Jul 2026 at MetLife Stadium, NJ (England 3rd). COP30 held in Belém, Brazil (Nov 2025); COP31 opened 9 Nov 2026 in Antalya, Türkiye.',
    vintage: '2025–2026',
    highPriority: true,
  },
  {
    id: 'nobels-2026',
    category: 'International & Nobels',
    indicator: '2026 Nobel Prize Laureates (All 6 Categories)',
    value: 'Lit: Anne Carson • Peace: Navi Pillay • Econ: Hall & Woodford',
    details: 'Physics: Francis Halzen (IceCube Neutrino Observatory); Chemistry: Henri B. Kagan & Kenso Soai (asymmetric synthesis); Medicine: Karl Deisseroth, Peter Hegemann & Georg Nagel (Optogenetics).',
    vintage: 'Oct 2026',
    highPriority: true,
  },
];

export interface NctbMatrixRow {
  subject: ExamSubject;
  weight: string;
  tier: 'Tier 1' | 'Tier 2';
  highYieldTopics: string;
  nctbChapters: string;
  companionBook: string;
}

export const NCTB_CHAPTER_MATRIX: NctbMatrixRow[] = [
  {
    subject: 'Bangla',
    weight: '20m (25–27%)',
    tier: 'Tier 1',
    highYieldTopics: 'সন্ধি বিচ্ছেদ, ব্যাসবাক্যসহ সমাস, এক কথায় প্রকাশ, বাগধারা, প্রকৃতি-প্রত্যয়, উপসর্গ, পদ প্রকরণ (সর্বনাম ১০ প্রকার/বিশেষণ/অনুসর্গ), ধ্বনি ও বর্ণ, বচন, বানান শুদ্ধি',
    nctbChapters: 'Classic Pre-2021 Class 9–10 বাংলা ভাষার ব্যাকরণ (Ch. 1–5) + 2023/2026 ব্যাকরণ ও নির্মিতি',
    companionBook: 'MP3 Bangla + Bangla Academy Spelling Rules',
  },
  {
    subject: 'Bangla',
    weight: 'Literature (~9%)',
    tier: 'Tier 2',
    highYieldTopics: 'কারক ও বিভক্তি, বাক্য ও বাচ্য, মধ্যযুগ (চর্যাপদ, বৈষ্ণব পদাবলি, বিদ্যাপতি), রবীন্দ্রনাথ, নজরুল, জসীম উদ্‌দীন, সৈয়দ মুজতবা আলী, মানিক বন্দ্যোপাধ্যায়',
    nctbChapters: 'Class 9–10 বাংলা সাহিত্য (author profiles & literary works only)',
    companionBook: 'Oracle / Agrodoot Literature Tables',
  },
  {
    subject: 'English',
    weight: '20m (25–26%)',
    tier: 'Tier 1',
    highYieldTopics: 'Appropriate Prepositions, Idioms & Phrases, Correct Spelling, Sentence Correction (Redundancy/SVA/Since-For), Voice Change, Antonyms/Synonyms, Bangla-to-English Translation',
    nctbChapters: 'Class 9–10 English Grammar and Composition (Prepositions, Voice, Right Form of Verbs, Transformation, Translation)',
    companionBook: 'Master English (Md. Jahangir Alam) / English for Competitive Exams',
  },
  {
    subject: 'Mathematics',
    weight: '20m (20–25%)',
    tier: 'Tier 1',
    highYieldTopics: 'Time & Work / Unitary Method, Problems on Ages, Pipes & Cisterns, Percentage & Profit-Loss, Ratio & Alligation, Algebraic Formulas ($a^2+b^2+c^2$, cubes), Cubic Factorization (Remainder Theorem)',
    nctbChapters: 'Class 8 গণিত Ch. 2.1–2.2, 4.1–4.3 • Class 9–10 গণিত Ch. 3.1–3.5, 11.1–11.2',
    companionBook: "Khairul's Basic Math (MCQ) + Khairul's Written Math",
  },
  {
    subject: 'Mathematics',
    weight: 'Basic Stats + Tier 2',
    tier: 'Tier 2',
    highYieldTopics: 'Trains/Boats, SI & CI, LCM/HCF, Exponents/Logs, Mensuration, Mean/Median/Mode, Population SD $\\sigma$, CV, Probability, Laspeyres/Paasche Index',
    nctbChapters: 'Class 9–10 গণিত Ch. 4.1–4.2, 16.1–16.4, 17 • HSC Statistics 1st & 2nd Paper',
    companionBook: 'Past PSC/BBS Math Question Banks',
  },
  {
    subject: 'GK & BBS',
    weight: '20m (25%)',
    tier: 'Tier 1',
    highYieldTopics: 'Statistics Act 2013, 8 BBS Wings, PHC 2022, Econ Census 2024, HIES 2022, SVRS 2023, LFS 2024, FY26p GDP, FY27 Budget, 2026 Nobels, UNSG, Liberation War, Constitution, Science & ICT Shortcuts',
    nctbChapters: 'Class 9–10 বাংলাদেশ ও বিশ্বপরিচয়, বিজ্ঞান & তথ্য ও যোগাযোগ প্রযুক্তি',
    companionBook: 'BBS Statistical Pocketbook 2025 + MP3 GK + Current Affairs Dec 2026',
  },
];

export const VIVA_DOCUMENT_CHECKLIST = [
  'Online-filled Application Form (Applicant Copy) & color-printed Written Exam Admit Card (attested by Grade-9+ Gazetted Officer).',
  '2 recent passport-size color photographs.',
  'All original/provisional educational certificates from SSC through Honours/Bachelor in Statistics, Economics, or Mathematics (+ Equivalence Certificate if foreign degree).',
  'National Identity (NID) Card (original + attested photocopy).',
  'Citizenship Certificate issued by Union Parishad Chairman, Pourashava Mayor, or City Corporation Ward Councilor.',
  'Original No Objection Certificate (NOC) from appointing authority if currently employed in Govt / Semi-Govt / Autonomous body (advance copies not accepted).',
  'Quota Certificates (only if claimed online): MoLWA certificate (FF children), DC certificate (Ethnic Minorities), DSS certificate (Physical Disability), or Civil Surgeon certificate (Third Gender).',
];

export const INITIAL_DIAGNOSTIC_GUIDES: DiagnosticGuide[] = [
  {
    diagId: 'diag-bbs-2027-strategy',
    targetUid: null,
    batchId: 'bbs-sa-jsa-2027',
    targetLabel: 'Batch: BBS SA / JSA 2026–2027 Intensive',
    title: 'BBS SA/JSA 2027 Strategic Diagnostic & 65+/80 Merit Blueprint',
    summary:
      'Admin-published action blueprint prioritizing the 50% Language Core, 18–20/20 NCTB Written Math lock-in, and verified 2025–2026 BBS data figures.',
    format: 'html',
    htmlContent: `
<div style="font-family: 'Hind Siliguri', 'Plus Jakarta Sans', sans-serif; color: #0f172a; line-height: 1.65; padding: 8px;">
  <div style="background: linear-gradient(135deg, #1e1b4b, #312e81); color: #fff; padding: 20px 24px; border-radius: 14px; margin-bottom: 18px;">
    <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #a5b4fc; font-weight: 700;">BBS Grade-13 Recruitment Diagnostic</div>
    <h2 style="margin: 6px 0 4px; font-size: 22px; font-weight: 700;">Target Safe Merit Zone: 65.0 – 72.5 / 80 (81%–91%)</h2>
    <p style="margin: 0; font-size: 14px; color: #e0e7ff;">Statutory pass floor is 40/80 (50%), but May 2025 competition reached ~286.6 candidates per seat (24,361 applicants for 85 posts).</p>
  </div>

  <h3 style="font-size: 16px; color: #1e293b; border-left: 4px solid #4f46e5; padding-left: 10px; margin: 18px 0 10px;">1. Exam-Hall 90-Minute Written Time Budget</h3>
  <table style="width: 100%; border-collapse: collapse; font-size: 13.5px; margin-bottom: 16px;">
    <thead>
      <tr style="background: #f1f5f9; text-align: left;">
        <th style="padding: 8px 10px; border: 1px solid #cbd5e1;">Section</th>
        <th style="padding: 8px 10px; border: 1px solid #cbd5e1;">Time Cap</th>
        <th style="padding: 8px 10px; border: 1px solid #cbd5e1;">Target Score</th>
        <th style="padding: 8px 10px; border: 1px solid #cbd5e1;">Zero-Loss Execution Focus</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600;">GK + Sci/ICT + BBS</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">12 min</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; color: #059669; font-weight: 700;">15–17 / 20</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">Attempt first for fast momentum; lock in 2025–26 BBS surveys &amp; 2026 Nobels.</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600;">বাংলা (Bangla)</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">20 min</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; color: #059669; font-weight: 700;">16.5–18 / 20</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">90.9% grammar! Memorize classic NCTB definitions (সর্বনাম ১০ প্রকার, অনুসর্গ, প্রত্যয়).</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600;">English</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">24 min</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; color: #059669; font-weight: 700;">15.5–17.5 / 20</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">100% applied grammar/vocab/translation — zero English literature.</td>
      </tr>
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600;">Mathematics (5×4)</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">28 min</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; color: #059669; font-weight: 700;">18–20 / 20</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">Max 5.5 min/problem. Show clean steps &amp; box final answer; no calculators allowed.</td>
      </tr>
      <tr style="background: #f8fafc;">
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0; font-weight: 600;">Spelling &amp; Audit</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">6 min</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">+2–3 saved</td>
        <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">Check Bangla বানান, English prepositions, and arithmetic units.</td>
      </tr>
    </tbody>
  </table>

  <h3 style="font-size: 16px; color: #1e293b; border-left: 4px solid #f59e0b; padding-left: 10px; margin: 18px 0 10px;">2. Critical Watchouts for Early 2027</h3>
  <ul style="padding-left: 20px; font-size: 14px; color: #334155;">
    <li><strong>Dual-Format Discipline:</strong> Clause 13 permits an MCQ screening test (60 min, -0.25 or -0.50 negative marking). Always clear your Mistake Vault using the 2-in-a-row rule.</li>
    <li><strong>Avoid Unofficial Blog Keys:</strong> Cross-check idioms like <em>round the clock</em> (means <em>continuously / 24 hours a day</em>, NOT "consciously").</li>
    <li><strong>Written vs. Viva Statistics:</strong> Keep written prep focused on Class 8–10 Arithmetic, Algebra &amp; Basic Stats (Mean/Median/SD/Laspeyres); reserve advanced Sampling &amp; Honours theory for Viva.</li>
  </ul>
</div>
    `.trim(),
    checklistItems: [
      { id: 'diag-chk-1', text: 'Verify online application & Teletalk SMS fee (Tk 112) before 31 Dec 2026 5:00 PM', subject: 'GK & BBS' },
      { id: 'diag-chk-2', text: 'Write classic NCTB Class 9–10 Bangla definitions (প্রত্যয়, উপসর্গ, সর্বনাম ১০ প্রকার, অনুসর্গ) from blank paper', subject: 'Bangla' },
      { id: 'diag-chk-3', text: 'Complete 20 Bangla-to-English complex/formal translations & 40 appropriate prepositions', subject: 'English' },
      { id: 'diag-chk-4', text: 'Drill 5 core Class 8–10 written math archetypes (Unitary, Ages, Pipes, Algebra Cubes, Cubic Factoring) without calculator', subject: 'Mathematics' },
      { id: 'diag-chk-5', text: 'Memorize 2025–2026 BBS Official Data Sheet ($3,020 GNI, 4.14% GDP, 1.17cr Units, 18.7% Poverty, 3.66% LFS)', subject: 'GK & BBS' },
      { id: 'diag-chk-6', text: 'Attempt Mock Test 3 (MCQ 70 Qs) and clear 100% of active Mistake Vault items twice in a row', subject: 'Mathematics' },
    ],
    status: 'published',
    createdBy: 'admin-seed',
    createdAt: '2026-12-29T06:00:00.000Z',
    updatedAt: '2026-12-29T06:00:00.000Z',
  },
];

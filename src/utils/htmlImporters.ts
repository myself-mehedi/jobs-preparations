import {
  DiagnosticChecklistItem,
  ExamSubject,
  McqQuestionFull,
  WrittenQuestionFull,
} from '../types/portal';

// ============================================================================
// SHARED HTML & JS-LITERAL UTILITIES (Zero eval(), XSS-safe extraction)
// ============================================================================

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function bnDigitsToAscii(str: string): string {
  return str.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&minus;/gi, '-')
    .replace(/&times;/gi, '×')
    .replace(/&rarr;/gi, '→')
    .replace(/&ge;/gi, '≥')
    .replace(/&le;/gi, '≤')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    });
}

function htmlToPlainText(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToLines(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function normalizeJobSubject(raw: unknown, fallbackIndex = 0, totalCount = 70): ExamSubject {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('bangla') || s === 'bn' || s.includes('bengali') || s.includes('বাংলা')) return 'Bangla';
  if (s.includes('eng') || s === 'en' || s.includes('ইংরেজি')) return 'English';
  if (
    s.includes('math') ||
    s.includes('stat') ||
    s.includes('arith') ||
    s.includes('algebra') ||
    s.includes('গণিত') ||
    s.includes('পরিসংখ্যান')
  ) {
    return 'Mathematics';
  }
  if (
    s.includes('gk') ||
    s.includes('general') ||
    s.includes('bbs') ||
    s.includes('sci') ||
    s.includes('ict') ||
    s.includes('computer') ||
    s.includes('সাধারণ জ্ঞান')
  ) {
    return 'GK & BBS';
  }

  // Fallback proportional buckets if section not specified
  const ratio = totalCount > 0 ? fallbackIndex / totalCount : 0;
  if (ratio < 0.25) return 'Bangla';
  if (ratio < 0.5) return 'English';
  if (ratio < 0.72) return 'Mathematics';
  return 'GK & BBS';
}

function normalizeAnswerIndex(rawAns: unknown): number {
  if (typeof rawAns === 'number' && Number.isInteger(rawAns) && rawAns >= 0 && rawAns <= 3) {
    return rawAns;
  }
  const str = String(rawAns ?? '').trim().toUpperCase();
  if (str === '0' || str === 'A' || str === 'ক') return 0;
  if (str === '1' || str === 'B' || str === 'খ') return 1;
  if (str === '2' || str === 'C' || str === 'গ') return 2;
  if (str === '3' || str === 'D' || str === 'ঘ') return 3;
  return 0;
}

function extractBalancedBracket(source: string, openIndex: number, openChar: '[' | '{', closeChar: ']' | '}'): string | null {
  if (openIndex < 0 || source[openIndex] !== openChar) return null;
  let depth = 0;
  let inString: '"' | "'" | '`' | null = null;
  let escaped = false;

  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openIndex, i + 1);
      }
    }
  }
  return null;
}

/**
 * Character-level JS array/object literal -> strict JSON converter (no eval()).
 * Handles comments, unquoted keys, single/template quotes, and trailing commas.
 */
function convertJsLiteralToJson(source: string): string {
  const out: string[] = [];
  const len = source.length;
  let i = 0;
  let lastSig = '';

  const skipWs = (idx: number): number => {
    let k = idx;
    while (k < len) {
      const c = source[k];
      const n = source[k + 1];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        k += 1;
      } else if (c === '/' && n === '/') {
        k += 2;
        while (k < len && source[k] !== '\n') k += 1;
      } else if (c === '/' && n === '*') {
        k += 2;
        while (k < len && !(source[k] === '*' && source[k + 1] === '/')) k += 1;
        k += 2;
      } else {
        break;
      }
    }
    return k;
  };

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      out.push(ch);
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      out.push('"');
      i += 1;
      while (i < len) {
        const sc = source[i];
        if (sc === '\\') {
          const esc = source[i + 1];
          const afterEsc = source[i + 2] || '';
          if (esc === undefined) break;
          if (esc === "'" || esc === '`') {
            out.push(esc);
          } else if (esc === '\n') {
            // line continuation
          } else if (esc === '\r' && afterEsc === '\n') {
            i += 1;
          } else if (esc === '"' || esc === '\\' || esc === '/') {
            out.push('\\', esc);
          } else if (esc === 'u' && /^[0-9a-fA-F]{4}/.test(source.slice(i + 2, i + 6))) {
            out.push('\\', 'u');
          } else if ((esc === 'n' || esc === 't' || esc === 'r') && !/[a-zA-Z]/.test(afterEsc)) {
            // Preserve genuine newline/tab escapes while keeping LaTeX commands (\neq, \times, \text, \right) intact
            out.push('\\', esc);
          } else {
            // Preserve LaTeX commands (\frac, \beta, \times, \text, \sqrt, etc.) as literal backslashes
            out.push('\\\\', esc);
          }
          i += 2;
          continue;
        }
        if (sc === quote) {
          i += 1;
          break;
        }
        if (sc === '"') out.push('\\"');
        else if (sc === '\n') out.push('\\n');
        else if (sc === '\r') {
          // skip
        } else if (sc === '\t') out.push('\\t');
        else out.push(sc);
        i += 1;
      }
      out.push('"');
      lastSig = '"';
      continue;
    }

    // Strip trailing commas before ] or }
    if (ch === ',') {
      const peek = skipWs(i + 1);
      if (source[peek] === ']' || source[peek] === '}') {
        i += 1;
        continue;
      }
      out.push(',');
      lastSig = ',';
      i += 1;
      continue;
    }

    // Quote unquoted object keys after { or ,
    if ((lastSig === '{' || lastSig === ',') && /[a-zA-Z_$]/.test(ch)) {
      let end = i + 1;
      while (end < len && /[a-zA-Z0-9_$]/.test(source[end])) end += 1;
      const afterIdent = skipWs(end);
      if (source[afterIdent] === ':') {
        out.push('"', source.slice(i, end), '"');
        lastSig = '"';
        i = end;
        continue;
      }
    }

    out.push(ch);
    lastSig = ch;
    i += 1;
  }

  return out.join('');
}

function tryParseJsArray(rawLiteral: string): unknown[] | null {
  try {
    const direct = JSON.parse(rawLiteral);
    if (Array.isArray(direct)) return direct;
  } catch {
    try {
      const normalized = convertJsLiteralToJson(rawLiteral);
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return null;
    }
  }
  return null;
}

function extractBalancedElements(
  html: string,
  tagName: string,
  predicate?: (openTag: string) => boolean,
): Array<{ openTag: string; innerHtml: string }> {
  const results: Array<{ openTag: string; innerHtml: string }> = [];
  const tokenRe = new RegExp(`<\\/?${tagName}\\b[^>]*>`, 'gi');
  let capturing = false;
  let depth = 0;
  let innerStart = -1;
  let openTag = '';
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(html)) !== null) {
    const tag = match[0];
    const isClosing = tag.startsWith('</');
    const isSelfClosing = /\/>$/.test(tag);

    if (!capturing) {
      if (!isClosing && !isSelfClosing && (!predicate || predicate(tag))) {
        capturing = true;
        depth = 1;
        innerStart = match.index + tag.length;
        openTag = tag;
      }
      continue;
    }

    if (isClosing) {
      depth -= 1;
      if (depth === 0) {
        results.push({ openTag, innerHtml: html.slice(innerStart, match.index) });
        capturing = false;
        innerStart = -1;
        openTag = '';
      }
    } else if (!isSelfClosing) {
      depth += 1;
    }
  }

  return results;
}

function getAttr(tag: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  if (!m) return '';
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? '').trim();
}

function extractTitleFromHtml(html: string, fallback: string): string {
  const patterns = [
    /<h1[^>]*\bid=["']topTitle["'][^>]*>([\s\S]*?)<\/h1>/i,
    /<div[^>]*class=["'][^"']*topbar-brand[^"']*["'][^>]*>[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/i,
    /<h1\b[^>]*>([\s\S]*?)<\/h1>/i,
    /<title\b[^>]*>([\s\S]*?)<\/title>/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const cleaned = htmlToPlainText(m[1]);
      if (cleaned) return cleaned.slice(0, 200);
    }
  }
  return fallback;
}

function extractDurationMinutes(html: string, defaultMin: number): number {
  const secExpr = /EXAM_DURATION_SEC\s*=\s*(\d+)\s*\*\s*(\d+)/i.exec(html);
  if (secExpr) {
    const mins = Math.round((Number(secExpr[1]) * Number(secExpr[2])) / 60);
    if (mins >= 5 && mins <= 240) return mins;
  }
  const secDirect = /EXAM_DURATION_SEC\s*=\s*(\d+)/i.exec(html);
  if (secDirect) {
    const mins = Math.round(Number(secDirect[1]) / 60);
    if (mins >= 5 && mins <= 240) return mins;
  }
  const ascii = bnDigitsToAscii(html);
  const textMatch = /(?:সময়|Duration|Time)\s*[:：\-]?\s*(\d{1,3})\s*(?:মিনিট|minutes?|mins?)/i.exec(ascii);
  if (textMatch) {
    const mins = Number.parseInt(textMatch[1], 10);
    if (mins >= 5 && mins <= 240) return mins;
  }
  return defaultMin;
}

function extractNegativeMark(html: string, fallback = 0.25): number {
  const ascii = bnDigitsToAscii(html);
  const m = /(?:negativeMark|NEG_MARK|নেগেটিভ|negative)[^0-9]{0,20}(0\.\d+|1(?:\.0)?)/i.exec(ascii);
  if (m) {
    const n = Number.parseFloat(m[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 2) return n;
  }
  return fallback;
}

// ============================================================================
// 1. MCQ MOCK TEST HTML IMPORTER
// ============================================================================

export interface ParsedHtmlMcqMock {
  title: string;
  subtitle: string;
  durationMin: number;
  negativeMark: number;
  totalMarks: number;
  passMarks: number;
  questions: McqQuestionFull[];
  counts: Record<ExamSubject, number>;
  sourceFormat: 'js-questions-array' | 'json-script' | 'semantic-html';
  warnings: string[];
}

export function parseHtmlMcqMock(htmlSource: string, examId: string): ParsedHtmlMcqMock {
  if (!htmlSource || !htmlSource.trim()) {
    throw new Error('HTML content is empty. Upload or paste a valid MCQ Mock HTML file.');
  }

  const warnings: string[] = [];
  let rawRows: unknown[] | null = null;
  let sourceFormat: ParsedHtmlMcqMock['sourceFormat'] = 'js-questions-array';

  // Strategy 1: JS variable array (`const QUESTIONS = [...]`, `window.QUESTIONS = [...]`, etc.)
  const declRe = /\b(?:const|let|var|window\.)\s*(?:QUESTIONS|MCQS|EXAM_QUESTIONS|QUIZ_DATA)\s*=\s*\[/gi;
  let m: RegExpExecArray | null;
  while ((m = declRe.exec(htmlSource)) !== null) {
    const openIdx = htmlSource.indexOf('[', m.index);
    const slice = extractBalancedBracket(htmlSource, openIdx, '[', ']');
    if (slice) {
      const parsed = tryParseJsArray(slice);
      if (parsed && parsed.length > 0) {
        rawRows = parsed;
        sourceFormat = 'js-questions-array';
        break;
      }
    }
  }

  // Strategy 2: <script type="application/json"> block
  if (!rawRows) {
    const jsonScriptRe = /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
    while ((m = jsonScriptRe.exec(htmlSource)) !== null) {
      try {
        const parsed = JSON.parse(m[1].trim());
        const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null;
        if (arr && arr.length > 0) {
          rawRows = arr;
          sourceFormat = 'json-script';
          break;
        }
      } catch {
        // continue
      }
    }
  }

  // Strategy 3: Semantic HTML question cards (.question-card, .mcq-item, [data-answer])
  if (!rawRows) {
    const cardEls = extractBalancedElements(
      htmlSource,
      'div',
      (tag) => /\bdata-answer\s*=|class=["'][^"']*(?:question-card|mcq-card|mcq-item|question-block)[^"']*["']/i.test(tag),
    );
    if (cardEls.length > 0) {
      const extracted: Array<Record<string, unknown>> = [];
      for (const card of cardEls) {
        const dataAns = getAttr(card.openTag, 'data-answer') || getAttr(card.openTag, 'data-correct');
        const dataSubj = getAttr(card.openTag, 'data-subject') || getAttr(card.openTag, 'data-section');
        const dataTopic = getAttr(card.openTag, 'data-topic');
        const promptMatch =
          card.innerHtml.match(/<(?:p|h3|h4|div)[^>]*class=["'][^"']*(?:prompt|q-text|question-text)[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|h3|h4|div)>/i) ||
          card.innerHtml.match(/<(?:p|h3|h4)\b[^>]*>([\s\S]*?)<\/(?:p|h3|h4)>/i);
        const liMatches = Array.from(card.innerHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)).map((li) =>
          htmlToPlainText(li[1]),
        );
        const expMatch = card.innerHtml.match(
          /<(?:div|p)[^>]*class=["'][^"']*(?:explanation|exp|solution)[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|p)>/i,
        );
        if (promptMatch && liMatches.length >= 4) {
          extracted.push({
            section: dataSubj,
            topic: dataTopic || 'General',
            q: htmlToPlainText(promptMatch[1]),
            opts: liMatches.slice(0, 4),
            ans: dataAns || 0,
            exp: expMatch ? htmlToPlainText(expMatch[1]) : '',
          });
        }
      }
      if (extracted.length > 0) {
        rawRows = extracted;
        sourceFormat = 'semantic-html';
      }
    }
  }

  if (!rawRows || rawRows.length === 0) {
    throw new Error(
      'No MCQ questions found in this HTML. Supported formats: `const QUESTIONS = [...]` (like mocktest OMR HTML), `<script type="application/json">`, or `.question-card[data-answer]` HTML blocks.',
    );
  }

  if (rawRows.length > 250) {
    warnings.push(`HTML contained ${rawRows.length} questions; capped at 250 (Firestore rule max).`);
    rawRows = rawRows.slice(0, 250);
  }

  const questions: McqQuestionFull[] = [];
  const counts: Record<ExamSubject, number> = {
    Bangla: 0,
    English: 0,
    Mathematics: 0,
    'GK & BBS': 0,
  };

  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i] as Record<string, unknown> | null;
    if (!row || typeof row !== 'object') {
      warnings.push(`Skipped malformed question entry at row #${i + 1}.`);
      continue;
    }

    const rawPrompt = String(row.q ?? row.prompt ?? row.question ?? '').trim();
    const prompt = htmlToPlainText(rawPrompt);
    const rawOpts = Array.isArray(row.opts)
      ? row.opts
      : Array.isArray(row.options)
        ? row.options
        : [row.optionA, row.optionB, row.optionC, row.optionD];

    if (!prompt || rawOpts.length < 4) {
      warnings.push(`Skipped row #${i + 1}: missing prompt or 4 options.`);
      continue;
    }

    const options: [string, string, string, string] = [
      htmlToPlainText(String(rawOpts[0] ?? '')),
      htmlToPlainText(String(rawOpts[1] ?? '')),
      htmlToPlainText(String(rawOpts[2] ?? '')),
      htmlToPlainText(String(rawOpts[3] ?? '')),
    ];

    if (options.some((o) => !o)) {
      warnings.push(`Skipped row #${i + 1}: one or more options are blank.`);
      continue;
    }

    const subject = normalizeJobSubject(row.subject ?? row.section, i, rawRows.length);
    counts[subject] += 1;
    const topic = htmlToPlainText(String(row.topic ?? row.sub ?? row.category ?? 'General')).slice(0, 80) || 'General';
    const correctIndex = normalizeAnswerIndex(row.ans ?? row.correctIndex ?? row.answer);
    const explanation = htmlToPlainText(String(row.exp ?? row.explanation ?? row.hint ?? '')).slice(0, 1200);
    const marks = Number(row.marks) > 0 ? Number(row.marks) : 1;

    questions.push({
      questionId: `${examId}_q${questions.length + 1}`,
      examId,
      order: questions.length + 1,
      subject,
      topic,
      prompt,
      options,
      correctIndex,
      explanation: explanation || 'Review official textbook & BBS syllabus note.',
      marks,
    });
  }

  if (questions.length === 0) {
    throw new Error('Found question array in HTML, but no valid 4-option MCQs could be extracted.');
  }

  const title = extractTitleFromHtml(htmlSource, 'Imported MCQ Mock Test');
  const durationMin = extractDurationMinutes(htmlSource, questions.length >= 60 ? 60 : Math.max(15, questions.length));
  const negativeMark = extractNegativeMark(htmlSource, 0.25);
  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const passMarks = Math.round(totalMarks * 0.5);
  const subtitle = `${questions.length} MCQs • ${durationMin} Min • -${negativeMark} Neg. Mark • Bangla ${counts.Bangla}, Eng ${counts.English}, Math ${counts.Mathematics}, GK/BBS ${counts['GK & BBS']}`;

  return {
    title,
    subtitle,
    durationMin,
    negativeMark,
    totalMarks,
    passMarks,
    questions,
    counts,
    sourceFormat,
    warnings,
  };
}

// ============================================================================
// 2. WRITTEN MOCK TEST HTML IMPORTER
// ============================================================================

export interface ParsedHtmlWrittenMock {
  title: string;
  subtitle: string;
  durationMin: number;
  totalMarks: number;
  passMarks: number;
  questions: WrittenQuestionFull[];
  counts: Record<ExamSubject, number>;
  rubricsFound: number;
  sourceFormat: 'js-written-array' | 'section-form-html' | 'heading-html';
  warnings: string[];
}

function parseMarksFromText(text: string, fallback = 4): number {
  const ascii = bnDigitsToAscii(text);
  const eqMatch = ascii.match(/=\s*(\d+(?:\.\d+)?)/);
  if (eqMatch) {
    const val = Number.parseFloat(eqMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 40) return val;
  }
  const markWord = ascii.match(/(\d+(?:\.\d+)?)\s*(?:marks?|নম্বর|m\b)/i);
  if (markWord) {
    const val = Number.parseFloat(markWord[1]);
    if (Number.isFinite(val) && val > 0 && val <= 40) return val;
  }
  return fallback;
}

export function parseHtmlWrittenMock(htmlSource: string, examId: string): ParsedHtmlWrittenMock {
  if (!htmlSource || !htmlSource.trim()) {
    throw new Error('HTML content is empty. Upload or paste a Written Mock HTML file.');
  }

  const warnings: string[] = [];
  const questions: WrittenQuestionFull[] = [];
  const counts: Record<ExamSubject, number> = {
    Bangla: 0,
    English: 0,
    Mathematics: 0,
    'GK & BBS': 0,
  };
  let sourceFormat: ParsedHtmlWrittenMock['sourceFormat'] = 'section-form-html';

  // Strategy 1: Embedded JS array (`const WRITTEN_QUESTIONS = [...]`) or JSON script
  const jsRe = /\b(?:const|let|var|window\.)\s*(?:WRITTEN_QUESTIONS|WRITTEN_PAPER)\s*=\s*\[/gi;
  const jsMatch = jsRe.exec(htmlSource);
  if (jsMatch) {
    const openIdx = htmlSource.indexOf('[', jsMatch.index);
    const slice = extractBalancedBracket(htmlSource, openIdx, '[', ']');
    const parsed = slice ? tryParseJsArray(slice) : null;
    if (parsed && parsed.length > 0) {
      sourceFormat = 'js-written-array';
      parsed.slice(0, 100).forEach((item, idx) => {
        const row = item as Record<string, unknown>;
        const prompt = htmlToPlainText(String(row.prompt ?? row.q ?? row.title ?? ''));
        if (!prompt) return;
        const subject = normalizeJobSubject(row.subject ?? row.part, idx, parsed.length);
        counts[subject] += 1;
        questions.push({
          questionId: `${examId}_wq${questions.length + 1}`,
          examId,
          order: questions.length + 1,
          subject,
          topic: htmlToPlainText(String(row.topic ?? 'Written')) || 'Written',
          partLabel: htmlToPlainText(String(row.partLabel ?? `Part: ${subject}`)),
          prompt,
          subItems: Array.isArray(row.subItems) ? row.subItems.map((s) => htmlToPlainText(String(s))).filter(Boolean) : undefined,
          marks: Number(row.marks) > 0 ? Number(row.marks) : 4,
          recommendedMin: Number(row.recommendedMin) > 0 ? Number(row.recommendedMin) : 5,
          modelAnswer: htmlToPlainText(String(row.modelAnswer ?? row.solution ?? row.rubric ?? '')),
          markingCriteria: Array.isArray(row.markingCriteria)
            ? row.markingCriteria.map((c) => htmlToPlainText(String(c))).filter(Boolean)
            : ['Clear step-by-step accuracy'],
        });
      });
    }
  }

  // Strategy 2: Structured <section> / .avoid-break / <textarea> + #rubricModal (exact mocktest pattern!)
  if (questions.length === 0) {
    const cleanHtml = htmlSource.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    const mainMatch = cleanHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const bodyMatch = cleanHtml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const workingHtml = mainMatch?.[1] || bodyMatch?.[1] || cleanHtml;

    // Extract rubrics from #rubricModal or .rubric-item blocks if present
    const rubricMap = new Map<number, string>();
    const rubricModalEls = extractBalancedElements(
      cleanHtml,
      'div',
      (tag) => /\bid=["']rubricModal["']|class=["'][^"']*(?:rubric-card|model-answer|rubric-item)[^"']*["']/i.test(tag),
    );
    if (rubricModalEls.length > 0) {
      const rubricTextBlocks = rubricModalEls.flatMap((el) => {
        const innerCards = extractBalancedElements(
          el.innerHtml,
          'div',
          (t) => /class=["'][^"']*(?:rubric|answer|solution|border)[^"']*["']/i.test(t),
        );
        return innerCards.length > 0 ? innerCards.map((c) => htmlToLines(c.innerHtml)) : [htmlToLines(el.innerHtml)];
      });
      rubricTextBlocks.forEach((txt, idx) => {
        if (txt.length > 5) rubricMap.set(idx + 1, txt.slice(0, 2000));
      });
    }

    const sections = extractBalancedElements(workingHtml, 'section');
    const containers = sections.length > 0 ? sections : [{ openTag: '', innerHtml: workingHtml }];

    for (let sIdx = 0; sIdx < containers.length; sIdx += 1) {
      const sec = containers[sIdx];
      const headingMatch = sec.innerHtml.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i);
      const partHeading = headingMatch ? htmlToPlainText(headingMatch[1]) : '';
      const subject = normalizeJobSubject(
        getAttr(sec.openTag, 'data-subject') || partHeading,
        sIdx,
        containers.length,
      );

      let blocks = extractBalancedElements(
        sec.innerHtml,
        'div',
        (tag) => /class=["'][^"']*(?:avoid-break|written-question|question-box|question-card)[^"']*["']/i.test(tag),
      );
      if (blocks.length === 0) {
        blocks = extractBalancedElements(sec.innerHtml, 'div').filter((b) => /<textarea\b/i.test(b.innerHtml));
      }

      if (blocks.length > 0) {
        sourceFormat = 'section-form-html';
        for (const blk of blocks) {
          if (questions.length >= 100) break;
          const pMatches = Array.from(blk.innerHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)).map((pm) =>
            htmlToPlainText(pm[1]),
          );
          const prompt = pMatches[0] || htmlToPlainText(blk.innerHtml.split(/<textarea/i)[0] || '');
          if (!prompt) continue;

          const labelMatches = Array.from(blk.innerHtml.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/gi))
            .map((lm) => htmlToPlainText(lm[1]))
            .filter((t) => t.length > 1);
          const liMatches = Array.from(blk.innerHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi))
            .map((lm) => htmlToPlainText(lm[1]))
            .filter((t) => t.length > 1);
          const subItems = labelMatches.length > 0 ? labelMatches : liMatches.length > 0 ? liMatches : undefined;

          const inlineRubric = blk.innerHtml.match(
            /<(?:div|details|p)[^>]*class=["'][^"']*(?:rubric|solution|model-answer)[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|details|p)>/i,
          );
          const qNum = questions.length + 1;
          const modelAnswer = inlineRubric
            ? htmlToLines(inlineRubric[1])
            : rubricMap.get(qNum) || '';
          const marks = parseMarksFromText(blk.innerHtml.slice(0, 350), 4);

          counts[subject] += 1;
          questions.push({
            questionId: `${examId}_wq${qNum}`,
            examId,
            order: qNum,
            subject,
            topic: getAttr(blk.openTag, 'data-topic') || subject,
            partLabel: partHeading || `Part: ${subject}`,
            prompt,
            subItems,
            marks,
            recommendedMin: Math.max(2, Math.round(marks * 1.2)),
            modelAnswer,
            markingCriteria: ['Complete steps & accurate final result'],
          });
        }
      } else {
        // Strategy 3: Plain heading + paragraph/list written paper HTML
        sourceFormat = 'heading-html';
        const qParas = Array.from(sec.innerHtml.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi))
          .map((pm) => htmlToPlainText(pm[1]))
          .filter((txt) => txt.length >= 6 && /^([০-৯0-9]+[.)।]|Q\d+)/i.test(txt));

        for (const txt of qParas) {
          if (questions.length >= 100) break;
          const qNum = questions.length + 1;
          const marks = parseMarksFromText(txt, 4);
          counts[subject] += 1;
          questions.push({
            questionId: `${examId}_wq${qNum}`,
            examId,
            order: qNum,
            subject,
            topic: subject,
            partLabel: partHeading || `Part: ${subject}`,
            prompt: txt,
            marks,
            recommendedMin: Math.max(2, Math.round(marks * 1.2)),
            modelAnswer: rubricMap.get(qNum) || '',
            markingCriteria: ['Accurate solution & presentation'],
          });
        }
      }
    }
  }

  if (questions.length === 0) {
    throw new Error(
      'No written questions could be parsed from this HTML. Include `<section>` blocks with `.avoid-break` / `.written-question` divs, numbered `<p>` items, or `const WRITTEN_QUESTIONS = [...]`.',
    );
  }

  const rubricsFound = questions.filter((q) => q.modelAnswer.trim().length > 0).length;
  if (rubricsFound === 0) {
    warnings.push('No model answers/rubrics found in HTML — you can add them in Exam Builder or include a `#rubricModal` / `.model-answer` block.');
  }

  const title = extractTitleFromHtml(htmlSource, 'Imported Written Mock Exam');
  const durationMin = extractDurationMinutes(htmlSource, 90);
  const totalMarks = Number(questions.reduce((sum, q) => sum + q.marks, 0).toFixed(1)) || 80;
  const passMarks = Math.round(totalMarks * 0.5);
  const subtitle = `${totalMarks} Marks • ${durationMin} Min • ${questions.length} Questions • ${rubricsFound} Rubrics Extracted`;

  return {
    title,
    subtitle,
    durationMin,
    totalMarks,
    passMarks,
    questions,
    counts,
    rubricsFound,
    sourceFormat,
    warnings,
  };
}

// ============================================================================
// 3. DIAGNOSTIC & STUDY GUIDE HTML IMPORTER
// ============================================================================

export interface ParsedHtmlGuide {
  title: string;
  summary: string;
  guideCategory: 'diagnostic' | 'study_guide';
  estimatedReadMin: number;
  sectionHeadings: string[];
  checklistItems: DiagnosticChecklistItem[];
  extractedMcqs: McqQuestionFull[];
  sanitizedHtml: string;
  warnings: string[];
}

const MAX_GUIDE_HTML_CHARS = 145_000;

export function parseHtmlGuide(htmlSource: string): ParsedHtmlGuide {
  if (!htmlSource || !htmlSource.trim()) {
    throw new Error('HTML content is empty. Upload or paste an HTML Diagnostic or Study Guide.');
  }

  const warnings: string[] = [];
  const title = extractTitleFromHtml(htmlSource, 'Imported Study & Diagnostic Guide');

  // Detect embedded JSON checklistTasks (like mocktest's diagnosticGuideParser)
  const checklistItems: DiagnosticChecklistItem[] = [];
  const seenTaskTexts = new Set<string>();

  const pushTask = (rawText: string, subj?: ExamSubject) => {
    const cleaned = htmlToPlainText(rawText).slice(0, 220);
    if (!cleaned || cleaned.length < 4 || seenTaskTexts.has(cleaned.toLowerCase())) return;
    if (checklistItems.length >= 60) return;
    seenTaskTexts.add(cleaned.toLowerCase());
    checklistItems.push({
      id: `imp-chk-${checklistItems.length + 1}`,
      text: cleaned,
      ...(subj ? { subject: subj } : {}),
    });
  };

  // 1) Try embedded JSON/JS checklistTasks array
  const chkDeclRe = /(?:checklistTasks|actionItems|tasks)\s*[:=]\s*\[/gi;
  const chkMatch = chkDeclRe.exec(htmlSource);
  if (chkMatch) {
    const openIdx = htmlSource.indexOf('[', chkMatch.index);
    const slice = extractBalancedBracket(htmlSource, openIdx, '[', ']');
    const arr = slice ? tryParseJsArray(slice) : null;
    if (arr) {
      for (const item of arr) {
        if (typeof item === 'string') {
          pushTask(item);
        } else if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const t = String(obj.title ?? obj.text ?? obj.task ?? '');
          const s = obj.subject ? normalizeJobSubject(obj.subject) : undefined;
          pushTask(t, s);
        }
      }
    }
  }

  // 2) Try <input type="checkbox"> labels or .checklist / .action-list <li> items
  const cleanNoScript = htmlSource.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  if (checklistItems.length === 0) {
    const checkboxLabels = Array.from(
      cleanNoScript.matchAll(/<label\b[^>]*>[\s\S]*?<input[^>]*type=["']checkbox["'][^>]*>([\s\S]*?)<\/label>/gi),
    );
    checkboxLabels.forEach((m) => pushTask(m[1]));

    const checklistUls = extractBalancedElements(
      cleanNoScript,
      'ul',
      (tag) => /class=["'][^"']*(?:checklist|action|recovery|todo|tasks)[^"']*["']/i.test(tag),
    );
    checklistUls.forEach((ul) => {
      const lis = Array.from(ul.innerHtml.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi));
      lis.forEach((li) => pushTask(li[1]));
    });
  }

  // Extract section headings (<h2> and <h3>)
  const sectionHeadings = Array.from(cleanNoScript.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi))
    .map((m) => htmlToPlainText(m[1]))
    .filter((h) => h.length > 2)
    .slice(0, 20);

  // Extract summary from meta description, .subtitle, or first substantial <p>
  const metaDesc = cleanNoScript.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const firstPara = Array.from(cleanNoScript.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
    .map((m) => htmlToPlainText(m[1]))
    .find((t) => t.length >= 25);
  const summary = htmlToPlainText(metaDesc || firstPara || `${sectionHeadings.length} sections imported from HTML`).slice(
    0,
    300,
  );

  // Detect optional embedded practice MCQs inside the HTML guide
  let extractedMcqs: McqQuestionFull[] = [];
  try {
    const probe = parseHtmlMcqMock(htmlSource, `guide-drill-${Date.now().toString(36)}`);
    extractedMcqs = probe.questions;
  } catch {
    extractedMcqs = [];
  }

  // Extract inner <body> (preserving <style> blocks!) and strip <script> tags for safe sandbox rendering
  const styleBlocks = Array.from(htmlSource.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi))
    .map((m) => m[0])
    .join('\n');
  const bodyInner = cleanNoScript.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || cleanNoScript;
  let sanitizedHtml = `${styleBlocks}\n${bodyInner}`.trim();

  if (sanitizedHtml.length > MAX_GUIDE_HTML_CHARS) {
    warnings.push(
      `HTML exceeded ${MAX_GUIDE_HTML_CHARS.toLocaleString()} characters; trimmed to fit Firestore security bounds.`,
    );
    sanitizedHtml = sanitizedHtml.slice(0, MAX_GUIDE_HTML_CHARS);
  }

  const plainWords = htmlToPlainText(bodyInner).split(/\s+/).filter(Boolean).length;
  const estimatedReadMin = Math.max(2, Math.min(60, Math.round(plainWords / 160)));
  const isDiagnostic = /diagnostic|weakness|mistake|recovery|audit|score\s*gap|দুর্বলতা/i.test(
    `${title} ${summary} ${sectionHeadings.join(' ')}`,
  );

  if (checklistItems.length === 0) {
    warnings.push('No checklist items detected automatically — you can add student action items manually below.');
  }

  return {
    title,
    summary,
    guideCategory: isDiagnostic ? 'diagnostic' : 'study_guide',
    estimatedReadMin,
    sectionHeadings,
    checklistItems,
    extractedMcqs,
    sanitizedHtml,
    warnings,
  };
}

// ============================================================================
// DOWNLOADABLE SAMPLE HTML TEMPLATES (Ready for Admin / AI Generation!)
// ============================================================================

export const SAMPLE_MCQ_HTML_TEMPLATE = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>BBS SA/JSA Screening Model Test — Set A</title>
</head>
<body>
  <div class="topbar-brand"><h1>BBS SA/JSA Screening Model Test — Set A</h1></div>
  <script>
    const EXAM_DURATION_SEC = 60 * 60; // 60 Minutes
    const NEG_MARK = 0.25;
    const QUESTIONS = [
      {
        id: 1,
        section: 'Bangla',
        topic: 'সন্ধি',
        q: '‘হিতৈষী’ শব্দের সঠিক সন্ধি বিচ্ছেদ কোনটি?',
        opts: ['হিত + এষী', 'হিত + ঐষী', 'হিতৈ + ষী', 'হিঃ + ঐষী'],
        ans: 1,
        exp: 'হিত + ঐষী = হিতৈষী (স্বরসন্ধি; অ + ঐ = ঐ)।'
      },
      {
        id: 2,
        section: 'English',
        topic: 'Appropriate Preposition',
        q: 'You should abstain ______ smoking.',
        opts: ['of', 'with', 'from', 'against'],
        ans: 2,
        exp: 'Abstain takes the preposition "from".'
      },
      {
        id: 3,
        section: 'Mathematics',
        topic: 'Algebra',
        q: 'If $x + \\frac{1}{x} = 4$, what is the value of $x^2 + \\frac{1}{x^2}$?',
        opts: ['12', '14', '16', '18'],
        ans: 1,
        exp: '$(x + 1/x)^2 - 2 = 16 - 2 = 14$.'
      },
      {
        id: 4,
        section: 'GK & BBS',
        topic: 'BBS Flagship Data',
        q: 'National Statistics Day in Bangladesh is observed on:',
        opts: ['20 October', '27 February', '15 June', '14 December'],
        ans: 1,
        exp: 'Statistics Act, 2013 was enacted on 27 February 2013.'
      }
    ];
  </script>
</body>
</html>`;

export const SAMPLE_WRITTEN_HTML_TEMPLATE = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>BBS SA/JSA Written Model Test — Schedule-2 (80 Marks)</title>
</head>
<body>
  <main>
    <h1>BBS SA/JSA Written Model Test — Schedule-2</h1>
    <p>সময়: ৯০ মিনিট | পূর্ণমান: ৮০</p>

    <section data-subject="Bangla">
      <h3>Part A: বাংলা (২০ নম্বর)</h3>
      <div class="avoid-break" data-topic="সন্ধি বিচ্ছেদ">
        <p>১। সন্ধি বিচ্ছেদ করুন: (৪ × ০.৫ = ২)</p>
        <label for="ans_q1a">(ক) নিরাময়</label><textarea id="ans_q1a"></textarea>
        <label for="ans_q1b">(খ) গায়ক</label><textarea id="ans_q1b"></textarea>
        <div class="model-answer">(ক) নিঃ + আময় | (খ) গৈ + অক</div>
      </div>
    </section>

    <section data-subject="Mathematics">
      <h3>Part C: Mathematics (20 Marks)</h3>
      <div class="avoid-break" data-topic="Cubic Factorization">
        <p>19. উৎপাদকে বিশ্লেষণ করুন: $x^3 - 6x^2 + 11x - 6$ (4 marks)</p>
        <textarea id="ans_q19"></textarea>
        <div class="model-answer">ধরি $f(x) = x^3 - 6x^2 + 11x - 6$। $f(1)=0 \\implies (x-1)(x-2)(x-3)$।</div>
      </div>
    </section>
  </main>
</body>
</html>`;

export const SAMPLE_GUIDE_HTML_TEMPLATE = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>BBS SA/JSA High-Yield Grammar &amp; Data Recovery Guide</title>
  <meta name="description" content="Actionable diagnostic guide targeting Bangla Sondhi, English Prepositions, and 2025-2026 BBS survey facts." />
  <style>
    .hero { background: linear-gradient(135deg,#1e1b4b,#312e81); color:#fff; padding:20px; border-radius:14px; }
    .card { border:1px solid #e2e8f0; border-radius:12px; padding:14px; margin-top:12px; }
  </style>
</head>
<body>
  <div class="hero">
    <h1>BBS SA/JSA High-Yield Grammar &amp; Data Recovery Guide</h1>
    <p>Focus on 50% Language weightage and verified 2025–2026 BBS statistical benchmarks.</p>
  </div>

  <div class="card">
    <h2>1. Bangla Applied Grammar Priority</h2>
    <p>Write classic NCTB Class 9–10 definitions (সর্বনাম ১০ প্রকার, প্রত্যয় ২ প্রকার, অনুসর্গ) from blank paper.</p>
  </div>

  <div class="card">
    <h2>2. Action Recovery Checklist</h2>
    <ul class="checklist">
      <li>Drill 40 Bangla সন্ধি ও সমাস splits by hand</li>
      <li>Memorize FY2025–26p GDP growth (4.14%) and Per Capita GNI ($3,020)</li>
      <li>Solve 5 written Class 8–10 arithmetic problems without calculator</li>
    </ul>
  </div>
</body>
</html>`;

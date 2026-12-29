import { ExamSubject, McqQuestionFull, WrittenQuestionFull } from '../types/portal';

const VALID_SUBJECTS: ExamSubject[] = ['Bangla', 'English', 'Mathematics', 'GK & BBS'];

function normalizeSubject(raw: string | undefined): ExamSubject {
  const val = (raw || '').trim().toLowerCase();
  if (val.includes('bangla') || val.includes('বাংলা')) return 'Bangla';
  if (val.includes('eng') || val.includes('ইংরেজি')) return 'English';
  if (val.includes('math') || val.includes('stat') || val.includes('গণিত')) return 'Mathematics';
  if (val.includes('gk') || val.includes('bbs') || val.includes('sci') || val.includes('ict')) return 'GK & BBS';
  return VALID_SUBJECTS[0];
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface BulkImportResult<T> {
  items: T[];
  errors: string[];
}

/**
 * Parses either JSON array or CSV rows into validated MCQ questions.
 * CSV headers: subject,topic,prompt,optionA,optionB,optionC,optionD,correctIndex,explanation,marks
 * correctIndex accepts 0-3 or A-D / ক-ঘ.
 */
export function parseBulkMcqQuestions(rawText: string, examId: string): BulkImportResult<McqQuestionFull> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { items: [], errors: ['Input is empty. Paste JSON or CSV content to import.'] };
  }

  const items: McqQuestionFull[] = [];
  const errors: string[] = [];

  const parseCorrectIndex = (val: unknown): number => {
    if (typeof val === 'number' && val >= 0 && val <= 3) return val;
    const str = String(val ?? '').trim().toUpperCase();
    if (str === '0' || str === 'A' || str === 'ক') return 0;
    if (str === '1' || str === 'B' || str === 'খ') return 1;
    if (str === '2' || str === 'C' || str === 'গ') return 2;
    if (str === '3' || str === 'D' || str === 'ঘ') return 3;
    return -1;
  };

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : [parsed];
      arr.forEach((row: Record<string, unknown>, idx: number) => {
        const prompt = String(row.prompt || row.question || '').trim();
        const optsRaw = Array.isArray(row.options)
          ? row.options.map((o) => String(o).trim())
          : [row.optionA, row.optionB, row.optionC, row.optionD].map((o) => String(o ?? '').trim());

        const correctIndex = parseCorrectIndex(row.correctIndex ?? row.answer);
        if (!prompt) {
          errors.push(`Row ${idx + 1}: Missing question prompt.`);
          return;
        }
        if (optsRaw.length < 4 || optsRaw.slice(0, 4).some((o) => !o)) {
          errors.push(`Row ${idx + 1}: Must provide all 4 non-empty options.`);
          return;
        }
        if (correctIndex < 0 || correctIndex > 3) {
          errors.push(`Row ${idx + 1}: Invalid correctIndex (use 0-3 or A-D).`);
          return;
        }

        items.push({
          questionId: String(row.questionId || `${examId}_q_${Date.now()}_${idx + 1}`),
          examId,
          order: idx + 1,
          subject: normalizeSubject(String(row.subject || '')),
          topic: String(row.topic || 'General').trim(),
          prompt,
          options: [optsRaw[0], optsRaw[1], optsRaw[2], optsRaw[3]],
          correctIndex,
          explanation: String(row.explanation || 'Review official textbook rule.').trim(),
          marks: Number(row.marks) > 0 ? Number(row.marks) : 1,
        });
      });
    } catch (err) {
      errors.push(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { items, errors };
  }

  // CSV mode
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { items: [], errors: ['CSV must contain a header row and at least one question row.'] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string, fallbackIdx: number) => {
    const found = headers.findIndex((h) => h === name || h.includes(name));
    return found >= 0 ? found : fallbackIdx;
  };

  const idxSubject = col('subject', 0);
  const idxTopic = col('topic', 1);
  const idxPrompt = col('prompt', 2);
  const idxA = col('optiona', 3);
  const idxB = col('optionb', 4);
  const idxC = col('optionc', 5);
  const idxD = col('optiond', 6);
  const idxCorrect = col('correct', 7);
  const idxExpl = col('explanation', 8);
  const idxMarks = col('marks', 9);

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const prompt = cells[idxPrompt] || '';
    const options: [string, string, string, string] = [
      cells[idxA] || '',
      cells[idxB] || '',
      cells[idxC] || '',
      cells[idxD] || '',
    ];
    const correctIndex = parseCorrectIndex(cells[idxCorrect]);

    if (!prompt) {
      errors.push(`CSV line ${i + 1}: Missing prompt.`);
      continue;
    }
    if (options.some((o) => !o)) {
      errors.push(`CSV line ${i + 1}: All 4 options (A-D) are required.`);
      continue;
    }
    if (correctIndex < 0) {
      errors.push(`CSV line ${i + 1}: Invalid correctIndex "${cells[idxCorrect] || ''}".`);
      continue;
    }

    items.push({
      questionId: `${examId}_q_${Date.now()}_${i}`,
      examId,
      order: items.length + 1,
      subject: normalizeSubject(cells[idxSubject]),
      topic: cells[idxTopic] || 'General',
      prompt,
      options,
      correctIndex,
      explanation: cells[idxExpl] || 'See marking explanation.',
      marks: Number(cells[idxMarks]) > 0 ? Number(cells[idxMarks]) : 1,
    });
  }

  return { items, errors };
}

/**
 * Parses JSON array into Written Questions with marking rubrics.
 */
export function parseBulkWrittenQuestions(rawText: string, examId: string): BulkImportResult<WrittenQuestionFull> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { items: [], errors: ['Input is empty.'] };
  }

  const items: WrittenQuestionFull[] = [];
  const errors: string[] = [];

  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : [parsed];
    arr.forEach((row: Record<string, unknown>, idx: number) => {
      const prompt = String(row.prompt || '').trim();
      if (!prompt) {
        errors.push(`Row ${idx + 1}: Missing prompt.`);
        return;
      }
      const subject = normalizeSubject(String(row.subject || ''));
      items.push({
        questionId: String(row.questionId || `${examId}_wq_${Date.now()}_${idx + 1}`),
        examId,
        order: idx + 1,
        subject,
        topic: String(row.topic || 'Written').trim(),
        partLabel: String(row.partLabel || `Part: ${subject}`).trim(),
        prompt,
        subItems: Array.isArray(row.subItems) ? row.subItems.map((s) => String(s)) : undefined,
        marks: Number(row.marks) > 0 ? Number(row.marks) : 4,
        recommendedMin: Number(row.recommendedMin) > 0 ? Number(row.recommendedMin) : 5,
        modelAnswer: String(row.modelAnswer || '').trim(),
        markingCriteria: Array.isArray(row.markingCriteria)
          ? row.markingCriteria.map((c) => String(c))
          : ['Accurate steps and final answer'],
      });
    });
  } catch (err) {
    errors.push(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { items, errors };
}

export const SAMPLE_MCQ_CSV_TEMPLATE = `subject,topic,prompt,optionA,optionB,optionC,optionD,correctIndex,explanation,marks
Mathematics,Algebra,"If $x + \\frac{1}{x} = 4$, what is the value of $x^2 + \\frac{1}{x^2}$?",12,14,16,18,B,"$(x + \\frac{1}{x})^2 - 2 = 16 - 2 = 14$",1
Bangla,সন্ধি,"‘হিতৈষী’ শব্দের সঠিক সন্ধি বিচ্ছেদ কোনটি?",হিত + এষী,হিত + ঐষী,হিতৈ + ষী,হিঃ + ঐষী,B,"অ + ঐ = ঐ (স্বরসন্ধি)",1`;

export const SAMPLE_WRITTEN_JSON_TEMPLATE = JSON.stringify(
  [
    {
      subject: 'Mathematics',
      topic: 'Cubic Factorization',
      partLabel: 'Part C: Mathematics',
      prompt: 'উৎপাদকে বিশ্লেষণ করুন: $x^3 - 6x^2 + 11x - 6$',
      marks: 4,
      recommendedMin: 6,
      modelAnswer: 'ধরি $f(x) = x^3 - 6x^2 + 11x - 6$। $f(1) = 0 \\implies (x-1)$ উৎপাদক। অতএব $(x-1)(x-2)(x-3)$।',
      markingCriteria: [
        'Identifying root x=1 via Remainder Theorem (1 mark)',
        'Factoring quadratic residual x^2 - 5x + 6 (2 marks)',
        'Final factorized expression (x-1)(x-2)(x-3) (1 mark)',
      ],
    },
  ],
  null,
  2,
);

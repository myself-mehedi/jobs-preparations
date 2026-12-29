import { handleGradeAttempt } from '../src/server/gradeHandler.ts';

interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
}

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Only POST requests are accepted.' });
    return;
  }

  const result = handleGradeAttempt(req.body);
  res.status(result.status).json(result.payload);
}

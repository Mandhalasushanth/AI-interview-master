
'use server';

import { z } from 'zod';
import { generateInterviewQuestions, type GenerateInterviewQuestionsInput } from '@/ai/flows/generate-interview-questions';
import { provideAnswerFeedback, type ProvideAnswerFeedbackInput } from '@/ai/flows/provide-answer-feedback';

const generateSchema = z.object({
  role: z.string().min(1, 'Role is required.'),
  company: z.string().min(1, 'Company is required.'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
});

const feedbackSchema = z.object({
  question: z.string(),
  answer: z.string(),
  role: z.string(),
  company: z.string(),
});

export async function generateQuestionsAction(data: GenerateInterviewQuestionsInput) {
  const validatedData = generateSchema.safeParse(data);
  if (!validatedData.success) {
    const error = validatedData.error.errors.map((e) => e.message).join(' ');
    return { error };
  }
  try {
    const result = await generateInterviewQuestions(validatedData.data);
    if (!result.questions || result.questions.length === 0) {
      return { error: 'The AI could not generate questions. Please try different inputs.' };
    }
    return { questions: result.questions };
  } catch (e) {
    console.error(e);
    return { error: 'An unexpected error occurred while generating questions.' };
  }
}

export async function getFeedbackAction(data: ProvideAnswerFeedbackInput) {
    const validatedData = feedbackSchema.safeParse(data);
    if (!validatedData.success) {
      const error = validatedData.error.errors.map((e) => e.message).join(' ');
      return { error };
    }
    try {
      const result = await provideAnswerFeedback(validatedData.data);
      return { feedback: result };
    } catch (e) {
      console.error(e);
      return { error: 'An unexpected error occurred while getting feedback.' };
    }
}

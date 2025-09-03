
'use client';

import { useState, useRef, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Sparkles, Send, RefreshCw, Mic, Square, Play, Pause, Star, Bot } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useToast } from '@/hooks/use-toast';
import { generateQuestionsAction, getFeedbackAction } from '@/app/actions';
import { LogoIcon } from '@/components/icons';
import type { ProvideAnswerFeedbackOutput } from '@/ai/flows/provide-answer-feedback';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from './ui/badge';

const formSchema = z.object({
  role: z.string().min(1, 'Role is required.'),
  company: z.string().min(1, 'Company is required.'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
});

type FormValues = z.infer<typeof formSchema>;

type InterviewState = 'CONFIG' | 'GENERATING' | 'INTERVIEWING' | 'RECORDING' | 'EVALUATING' | 'FEEDBACK' | 'COMPLETE' | 'ERROR';

type SessionHistoryItem = {
  question: string;
  answer: string;
  feedback: ProvideAnswerFeedbackOutput;
};

export function InterviewFlow() {
  const [interviewState, setInterviewState] = useState<InterviewState>('CONFIG');
  const [interviewConfig, setInterviewConfig] = useState<FormValues | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [feedback, setFeedback] = useState<ProvideAnswerFeedbackOutput | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<any | null>(null);
  const [isSpeechRecognitionSupported, setIsSpeechRecognitionSupported] = useState(true);

  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      role: 'Software Engineer',
      company: 'TechCorp',
      difficulty: 'medium',
    },
  });

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSpeechRecognitionSupported(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      setCurrentAnswer(finalTranscript + interimTranscript);
    };
    
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      toast({
        variant: 'destructive',
        title: 'Speech Recognition Error',
        description: `An error occurred: ${event.error}. Please try again.`,
      });
      setInterviewState('INTERVIEWING');
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };

  }, [toast]);
  

  useEffect(() => {
    if (feedback?.feedbackAudio) {
      const audio = new Audio(feedback.feedbackAudio);
      audioRef.current = audio;
      audio.onplay = () => setIsPlaying(true);
      audio.onpause = () => setIsPlaying(false);
      audio.onended = () => setIsPlaying(false);
      audio.play();
    }
    return () => {
      audioRef.current?.pause();
    };
  }, [feedback]);


  const handleStartInterview = async (values: FormValues) => {
    setInterviewState('GENERATING');
    setInterviewConfig(values);
    const result = await generateQuestionsAction(values);
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
      setInterviewState('CONFIG');
    } else if (result.questions) {
      setQuestions(result.questions);
      setCurrentQuestionIndex(0);
      setSessionHistory([]);
      setInterviewState('INTERVIEWING');
    }
  };
  
  const handleToggleRecording = () => {
    if (interviewState === 'RECORDING') {
      recognitionRef.current?.stop();
      setInterviewState('INTERVIEWING');
    } else {
      setCurrentAnswer('');
      recognitionRef.current?.start();
      setInterviewState('RECORDING');
    }
  };

  const handleSubmitAnswer = async () => {
    if (!currentAnswer.trim() || !interviewConfig) return;
    setInterviewState('EVALUATING');
    const result = await getFeedbackAction({
      ...interviewConfig,
      question: questions[currentQuestionIndex],
      answer: currentAnswer,
    });
    if (result.error) {
      toast({ variant: 'destructive', title: 'Error', description: result.error });
      setInterviewState('INTERVIEWING');
    } else if (result.feedback) {
      setFeedback(result.feedback);
      setSessionHistory([
        ...sessionHistory,
        { question: questions[currentQuestionIndex], answer: currentAnswer, feedback: result.feedback },
      ]);
      setInterviewState('FEEDBACK');
    }
  };

  const handleNextQuestion = () => {
    setCurrentAnswer('');
    setFeedback(null);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
      setInterviewState('INTERVIEWING');
    } else {
      setInterviewState('COMPLETE');
    }
  };

  const handleStartNew = () => {
    setInterviewState('CONFIG');
    setQuestions([]);
    setCurrentQuestionIndex(0);
    setSessionHistory([]);
    form.reset();
  };
  
  const handleTogglePlayback = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
    }
  };

  const renderContent = () => {
    switch (interviewState) {
      case 'CONFIG':
        return (
          <Card className="w-full">
            <CardHeader>
              <div className="flex flex-col items-center gap-2 mb-4">
                 <LogoIcon className="h-12 w-12 text-primary" />
                 <h1 className="text-3xl font-bold font-headline text-center">AI Interview Ace</h1>
                 <p className="text-muted-foreground text-center max-w-md">
                   Sharpen your skills for your next tech interview. Select your target role, company, and difficulty to start practicing.
                 </p>
               </div>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleStartInterview)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="role"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Role</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Software Engineer" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="company"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Google, Meta" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="difficulty"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Difficulty</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a difficulty" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="easy">Easy</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="hard">Hard</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full">
                    <Sparkles className="mr-2 h-4 w-4" />
                    Start Interview
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        );

      case 'GENERATING':
      case 'EVALUATING':
        return (
          <div className="flex flex-col items-center justify-center p-12 gap-4 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <p className="text-lg font-medium text-muted-foreground">
              {interviewState === 'GENERATING' ? 'Generating your questions...' : 'Evaluating your answer...'}
            </p>
            <p className="text-sm text-muted-foreground">The AI is warming up. This may take a moment.</p>
          </div>
        );

      case 'INTERVIEWING':
      case 'RECORDING':
        return (
          <Card className="w-full">
            <CardHeader>
              <CardTitle>Question {currentQuestionIndex + 1} of {questions.length}</CardTitle>
              <Progress value={((currentQuestionIndex + 1) / questions.length) * 100} className="mt-2" />
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-lg font-semibold leading-relaxed">{questions[currentQuestionIndex]}</p>
              {!isSpeechRecognitionSupported && (
                 <Alert variant="destructive">
                    <AlertTitle>Speech Recognition Not Supported</AlertTitle>
                    <AlertDescription>
                      Your browser does not support the Web Speech API. Please try a different browser like Chrome, or type your answer.
                    </AlertDescription>
                  </Alert>
              )}
              <div className="relative">
                <Textarea
                  placeholder={interviewState === 'RECORDING' ? 'Listening... We will transcribe your answer here.' : 'Prepare your answer, then click the microphone to start recording.'}
                  value={currentAnswer}
                  onChange={(e) => setCurrentAnswer(e.target.value)}
                  rows={10}
                  className="resize-none"
                  readOnly={interviewState === 'RECORDING'}
                />
                 <Button
                    size="icon"
                    variant={interviewState === 'RECORDING' ? 'destructive' : 'outline'}
                    className="absolute bottom-3 right-3 rounded-full h-10 w-10"
                    onClick={handleToggleRecording}
                    disabled={!isSpeechRecognitionSupported}
                  >
                    {interviewState === 'RECORDING' ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </Button>
              </div>
              <Button onClick={handleSubmitAnswer} disabled={!currentAnswer.trim()} className="w-full">
                <Send className="mr-2 h-4 w-4" />
                Submit Answer
              </Button>
            </CardContent>
          </Card>
        );

      case 'FEEDBACK':
        if (!feedback) return null;
        return (
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="text-primary" />
                AI Feedback
              </CardTitle>
              <CardDescription>Review the feedback on your answer for question {currentQuestionIndex + 1}.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col items-center justify-center p-4 bg-muted rounded-lg gap-2">
                  <h3 className="text-sm font-medium text-muted-foreground">Rating</h3>
                  <div className="flex items-baseline">
                    <span className="text-4xl font-bold">{feedback.rating}</span>
                    <span className="text-lg text-muted-foreground">/10</span>
                  </div>
                </div>
                <div className="flex flex-col items-center justify-center p-4 bg-muted rounded-lg gap-2">
                  <h3 className="text-sm font-medium text-muted-foreground">AI Generated?</h3>
                  <Badge variant={feedback.isAIGenerated ? 'destructive' : 'secondary'} className="text-base">
                    {feedback.isAIGenerated ? 'Likely Yes' : 'Likely No'}
                  </Badge>
                </div>
              </div>

               <div className="flex items-center gap-4 p-4 bg-muted rounded-lg">
                <Button size="icon" variant="outline" onClick={handleTogglePlayback} className="rounded-full h-12 w-12 flex-shrink-0">
                  {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
                </Button>
                <div className="flex-grow">
                  <h3 className="font-semibold text-lg">Play Audio Feedback</h3>
                  <p className="text-sm text-muted-foreground">Listen to the AI's feedback on your answer.</p>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-lg mb-2">Overall Feedback</h3>
                  <p className="text-muted-foreground whitespace-pre-wrap">{feedback.feedback}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-lg mb-2">Areas for Improvement</h3>
                  <p className="text-muted-foreground whitespace-pre-wrap">{feedback.areasForImprovement}</p>
                </div>
              </div>
              <Button onClick={handleNextQuestion} className="w-full">
                {currentQuestionIndex < questions.length - 1 ? 'Next Question' : 'Finish Interview'}
              </Button>
            </CardContent>
          </Card>
        );

      case 'COMPLETE':
        return (
          <Card className="w-full">
            <CardHeader className="items-center text-center">
              <CardTitle>Interview Complete!</CardTitle>
              <CardDescription>Great job! Here is a summary of your session.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <Accordion type="single" collapsible className="w-full">
                {sessionHistory.map((item, index) => (
                  <AccordionItem value={`item-${index}`} key={index}>
                    <AccordionTrigger>Question {index + 1}</AccordionTrigger>
                    <AccordionContent className="space-y-4">
                      <p className="font-semibold">{item.question}</p>
                      <div>
                        <h4 className="font-medium mb-2 text-sm text-primary">Your Answer</h4>
                        <p className="text-muted-foreground text-sm p-3 bg-muted rounded-md">{item.answer}</p>
                      </div>
                       <div>
                        <h4 className="font-medium mb-2 text-sm text-primary">AI Analysis</h4>
                         <div className="grid grid-cols-2 gap-2 text-sm mb-2">
                           <div className="flex items-center gap-2">
                             <Star className="w-4 h-4 text-yellow-500" />
                             <span className="font-semibold">Rating:</span> {item.feedback.rating}/10
                           </div>
                           <div className="flex items-center gap-2">
                             <Bot className="w-4 h-4 text-blue-500" />
                             <span className="font-semibold">AI Generated:</span> {item.feedback.isAIGenerated ? 'Yes' : 'No'}
                           </div>
                         </div>
                        <div className="text-muted-foreground text-sm p-3 border rounded-md space-y-2">
                           <p><span className="font-semibold">Feedback: </span>{item.feedback.feedback}</p>
                           <p><span className="font-semibold">Improvements: </span>{item.feedback.areasForImprovement}</p>
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
              <Button onClick={handleStartNew} className="w-full">
                <RefreshCw className="mr-2 h-4 w-4" />
                Start New Interview
              </Button>
            </CardContent>
          </Card>
        );
      
      case 'ERROR':
        return (
          <Card className="w-full">
            <CardHeader className="items-center text-center">
              <CardTitle>An Error Occurred</CardTitle>
              <CardDescription>{error}</CardDescription>
            </CardHeader>
            <CardContent>
               <Button onClick={handleStartNew} className="w-full">
                <RefreshCw className="mr-2 h-4 w-4" />
                Try Again
              </Button>
            </CardContent>
          </Card>
        );

      default:
        return null;
    }
  };

  return <div className="w-full">{renderContent()}</div>;
}

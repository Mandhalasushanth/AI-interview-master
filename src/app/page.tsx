import { InterviewFlow } from "@/components/interview-flow";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center p-4 sm:p-8 md:p-12">
      <div className="w-full max-w-3xl">
        <InterviewFlow />
      </div>
    </main>
  );
}

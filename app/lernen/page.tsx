import Link from "next/link";
import { DailyLearningExercise } from "@/components/daily-learning-exercise";

const trainingItems = [
  { label: "Eröffnungen", href: "/repertoire" },
  { label: "Mattsetzen", href: "/lernen/mattsetzen" },
  { label: "Endspiele", href: "/lernen/endspiele" },
  { label: "Schachregeln", href: "/lernen/regeln" },
  { label: "Insel-Lernpfad", href: "/lernen/inselwelt" },
];

export default function LearningPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <section aria-labelledby="training-title" className="mb-8">
          <h1 id="training-title" className="text-2xl font-semibold text-white">Training</h1>
          <nav aria-label="Trainingsbereiche" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {trainingItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl border border-[#d4af37]/20 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-[#d4af37]/45 hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </section>
        <DailyLearningExercise />
      </div>
    </main>
  );
}

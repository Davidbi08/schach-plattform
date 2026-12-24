import { LearningPathWorld } from "@/components/learning-path-world";

export default function LearningPathWorldPage() {
  return (
    <main className="min-h-screen bg-transparent px-4 py-6 text-white sm:px-7 sm:py-9 md:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#e7c95c]">ChessCage · Training</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">Die Insel-Lernwelt</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">Drei Hauptinseln, neun Level und ein Lernweg, der sich an deiner Spielstärke orientiert.</p>
        </header>
        <LearningPathWorld />
      </div>
    </main>
  );
}

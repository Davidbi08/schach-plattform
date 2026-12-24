import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Impressum",
  description: "Anbieterinformationen zu CHESSCAGE.",
};

export default function ImpressumPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-5 py-10 text-slate-100 sm:px-8 sm:py-14">
      <article className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300">Rechtliche Angaben</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Impressum</h1>

        <div className="mt-8 space-y-8">
          <section>
            <h2 className="text-xl font-semibold">Angaben gemäß § 5 DDG</h2>
            <address className="mt-3 text-sm leading-6 text-slate-300 not-italic">
              David Mattis Bickle<br />
              c/o Adressgeber<br />
              #2516<br />
              An der Alten Ziegelei 38<br />
              48157 Münster
            </address>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Kontakt</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              E-Mail: <a href="mailto:contact.davidbickle@gmail.com" className="text-amber-200 underline underline-offset-4">contact.davidbickle@gmail.com</a>
            </p>
          </section>
        </div>
      </article>
    </main>
  );
}

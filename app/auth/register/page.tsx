"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const { data, error } = await createClient().auth.signUp({ email, password });
      if (error) {
        setMessage(error.message);
        return;
      }
      if (data.session) {
        router.push("/profile/setup");
        return;
      }
      setMessage("Registrierung erfolgreich. Bitte bestätige zuerst deine E-Mail. Danach kannst du dich einloggen.");
    } catch (error) {
      console.error("Registrierung fehlgeschlagen:", error);
      setMessage("Registrierung momentan nicht möglich. Bitte überprüfe deine Verbindung und versuche es erneut.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-950 px-5 py-12 text-white">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="mb-7 inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white">
          <Image src="/logo.png" alt="" width={32} height={32} className="h-8 w-8 rounded-lg object-cover" />
          Zur Schachplattform
        </Link>
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-tight">Account erstellen</h1>
          <p className="mt-2 text-slate-400">Erstelle deinen Account für die Schachplattform.</p>
          <form onSubmit={handleRegister} className="mt-7 space-y-5">
            <div>
              <label htmlFor="register-email" className="mb-2 block text-sm font-medium text-slate-200">E-Mail</label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none transition focus:border-emerald-400"
                placeholder="deine@email.de"
              />
            </div>
            <div>
              <label htmlFor="register-password" className="mb-2 block text-sm font-medium text-slate-200">Passwort</label>
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={6}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none transition focus:border-emerald-400"
                placeholder="Mindestens 6 Zeichen"
              />
            </div>
            <button type="submit" disabled={loading} className="w-full rounded-lg bg-emerald-400 px-4 py-3 font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:opacity-50">
              {loading ? "Erstelle Account..." : "Account erstellen"}
            </button>
          </form>
          <p className="mt-6 border-t border-slate-800 pt-5 text-sm text-slate-400">
            Schon registriert? <Link href="/login" className="font-medium text-slate-200 underline underline-offset-4 hover:text-emerald-300">Einloggen</Link>
          </p>
          {message && <p role="status" className="mt-6 rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">{message}</p>}
        </section>
      </div>
    </main>
  );
}

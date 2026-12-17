"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase";

export function Login({ configError }: { configError?: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error)
      setError(
        error.message === "Invalid login credentials"
          ? "Email o contraseña incorrectos."
          : error.message
      );
  };

  return (
    <section className="ov-card ov-login" aria-label="Acceso">
      <h2>Acceso de personal</h2>
      <p className="muted">Inicia sesión para ver y guardar los proyectos.</p>
      {configError ? (
        <p className="login-error">{configError}</p>
      ) : (
        <form onSubmit={submit}>
          <label className="sel">
            Email
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="sel">
            Contraseña
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="login-error">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Entrando..." : "Entrar"}
          </button>
        </form>
      )}
    </section>
  );
}

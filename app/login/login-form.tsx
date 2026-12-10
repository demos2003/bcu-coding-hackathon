"use client";
import { useState } from "react";

// Inputs are readOnly (not disabled) while submitting: disabled fields are left out of the form data.
export default function LoginForm({ message }: { message?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <form method="post" action="/api/login" className="card login-card" onSubmit={() => setPending(true)} aria-busy={pending}>
      <h1>Care Home Monitor</h1>
      <p className="muted">Staff sign in</p>
      {message && <p role="alert" className="err">⚠ {message}</p>}
      <label>Email<input name="email" type="email" autoComplete="username" required autoFocus readOnly={pending} /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required readOnly={pending} /></label>
      <button type="submit" className="btn primary" disabled={pending}>
        {pending ? <><span className="spinner" aria-hidden /> Signing in…</> : "Sign in"}
      </button>
    </form>
  );
}

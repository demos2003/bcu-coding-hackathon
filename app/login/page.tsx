const MESSAGES: Record<string, string> = {
  "1": "Wrong email or password. Please try again.",
  "2": "Sign-in is unavailable right now. Please try again shortly.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <form method="post" action="/api/login" className="card login-card">
        <h1>Care Home Monitor</h1>
        <p className="muted">Staff sign in</p>
        {error && <p role="alert" className="err">⚠ {MESSAGES[error] ?? MESSAGES["1"]}</p>}
        <label>Email<input name="email" type="email" autoComplete="username" required autoFocus /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit" className="btn primary">Sign in</button>
      </form>
    </main>
  );
}

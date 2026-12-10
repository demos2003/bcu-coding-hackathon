import LoginForm from "./login-form";

const MESSAGES: Record<string, string> = {
  "1": "Wrong email or password. Please try again.",
  "2": "Sign-in is unavailable right now. Please try again shortly.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <LoginForm message={error ? (MESSAGES[error] ?? MESSAGES["1"]) : undefined} />
    </main>
  );
}

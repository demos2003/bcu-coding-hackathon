import ReplayTool from "./replay-tool";

export const metadata = { title: "Replay and report | Care Home Monitor" };

export default function ReplayPage() {
  return (
    <>
      <header className="top">
        <h1>Replay and report</h1>
        <a className="btn" href="/">Back to dashboard</a>
      </header>
      <ReplayTool />
    </>
  );
}

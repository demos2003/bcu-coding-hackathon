import "./globals.css";

export const metadata = { title: "Care Home Monitor", description: "Live traffic-light monitoring for care staff" };
export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Browser extensions (e.g. Grammarly) add attributes to <body> before React loads; this silences only that element.
  return (<html lang="en"><body suppressHydrationWarning>{children}</body></html>);
}

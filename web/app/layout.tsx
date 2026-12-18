import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SentinelForge — Blue-Team Hardening Platform',
  description: 'Defend the box, not just capture the flag.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 selection:bg-cyan-500/30">
        {children}
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import { AppShell } from '@/components/AppShell';
import { TokenLoomProvider } from '@/components/TokenLoomContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'TokenLoom — Unified LLM Gateway & Analytics',
  description:
    'Lightweight, open-source unified LLM gateway and analytics dashboard for OpenBot, OpenCode, Cursor, and Cline.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <TokenLoomProvider>
          <AppShell>{children}</AppShell>
        </TokenLoomProvider>
      </body>
    </html>
  );
}

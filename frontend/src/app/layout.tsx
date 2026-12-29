import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Navigation } from '@/components/navigation';
import { Tour, TourButton } from '@/components/tour';
import { WakeNotice } from '@/components/wake-notice';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'AI Business Operations Lab', template: '%s | AI Business Operations Lab' },
  description: 'An AI support agent that verifies customer claims against business records.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased lg:grid lg:grid-cols-[15rem_1fr]">
        <header className="border-b border-line bg-surface lg:min-h-screen lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-3 px-5 pt-4 lg:block lg:pt-6 lg:pb-2">
            <p className="font-semibold lg:mb-3">AI Business Operations Lab</p>
            <TourButton />
          </div>
          <Navigation />
        </header>
        <main className="mx-auto w-full max-w-5xl min-w-0 px-5 py-8 lg:px-10 lg:py-12">
          <WakeNotice />
          {children}
          <Tour />
        </main>
      </body>
    </html>
  );
}

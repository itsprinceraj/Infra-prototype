import type { Metadata } from 'next';
import './globals.css';
import { SidebarNav } from '@/components/SidebarNav';

export const metadata: Metadata = {
  title: 'Socialvert Ops | Employee Productivity & Client Progress',
  description: 'Event-driven Discord SOD/EOD automation, SLA alerts, Google Sheets sync, and AI insights.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col md:flex-row antialiased">
        <SidebarNav />
        <main className="flex-1 p-5 md:p-8 overflow-y-auto">{children}</main>
      </body>
    </html>
  );
}

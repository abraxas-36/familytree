import type { Metadata } from 'next';
import './globals.css';
import './account.css';

export const metadata: Metadata = {
  title: 'Thum',
  description: 'An interactive family tree with photos, documents and certificates',
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'FixMeter · Pay for verified AI results', template: '%s · FixMeter' },
  description: 'Repair product catalogue data and pay only for verified, accepted outcomes.',
};

export const viewport: Viewport = { themeColor: '#f7f8fc', colorScheme: 'light' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body>
        {children}
        <Toaster richColors closeButton visibleToasts={3} duration={5000} position="bottom-right" />
      </body>
    </html>
  );
}

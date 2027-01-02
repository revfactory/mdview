import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { ThemeSync } from '@/components/layout/theme-sync';
import { ANALYTICS_BOOTSTRAP_SCRIPT } from '@/lib/analytics-bootstrap';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme';
import { SITE_ORIGIN } from '@/lib/locale-paths';
import '../globals.css';
import '../(ko)/guides/guides.css';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  applicationName: 'MDView',
  manifest: '/manifest-en.webmanifest',
  icons: { icon: '/favicon.ico', apple: '/apple-touch-icon.png' },
};

export default function EnglishLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} /></head>
      <body className="font-sans antialiased">
        {children}
        <ThemeSync />
        <Script id="gtag-init" strategy="afterInteractive">{ANALYTICS_BOOTSTRAP_SCRIPT}</Script>
      </body>
    </html>
  );
}

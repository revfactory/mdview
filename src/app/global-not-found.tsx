import type { Metadata } from 'next';
import KoreanNotFound from './(ko)/not-found';
import './globals.css';

export const metadata: Metadata = {
  title: '페이지를 찾을 수 없습니다 | MDView',
  robots: { index: false, follow: true },
};

export default function GlobalNotFound() {
  return (
    <html lang="ko">
      <body className="font-sans antialiased"><KoreanNotFound /></body>
    </html>
  );
}

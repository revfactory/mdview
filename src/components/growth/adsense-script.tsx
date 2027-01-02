const ADSENSE_SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5006269656255106';

/** Only guide articles may render this. See src/app/(ko-guide)/layout.tsx. */
export function AdsenseScript() {
  return <script async src={ADSENSE_SRC} crossOrigin="anonymous" />;
}

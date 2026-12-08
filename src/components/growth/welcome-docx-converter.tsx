'use client';

import { DocxImportConverter } from './docx-import-converter';
import '../../app/(ko)/guides/guides.css';

export default function WelcomeDocxConverter({ initialFile, onOpeningChange }: {
  initialFile?: File;
  onOpeningChange: (opening: boolean) => void;
}) {
  return <DocxImportConverter initialFile={initialFile} onOpeningChange={onOpeningChange} />;
}

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // pdf.js 실행 파일을 빌드 전에 복사한 폴더(.gitignore 대상)
    "public/pdfjs/**",
    "public/ocr-v7/runtime/**",
  ]),
]);

export default eslintConfig;

import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      ".agents/**",
      "outreach/**",
      "reports/**",
      "seo-research/**",
      "scripts/**",
      "public/**",
      "supabase/**",
      "docs/**",
      "tests/**",
    ],
  },
];

export default eslintConfig;

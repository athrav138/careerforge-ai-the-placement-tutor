import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextCoreWebVitals,
  {
    ignores: [".next/**", ".worktrees/**", "out/**", "build/**", "next-env.d.ts"],
  },
];

export default config;

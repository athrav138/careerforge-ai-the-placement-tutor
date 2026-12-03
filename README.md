# CareerForge AI — The Placement Tutor

CareerForge AI is a student placement preparation application. Students can map skills to a target role, plan learning, practice aptitude questions and interviews, analyze a resume, track opportunities, and review readiness evidence.

## Technology

Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, Prisma, Neon PostgreSQL, Neon Managed Auth, Gemini (optional), and Playwright.

## Start locally

1. Use a supported Node.js/npm installation and install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and configure the required Neon database, Neon Auth, cookie secret, and site URL values. Keep real credentials private.
3. Run `npx prisma validate`, then review the target database and backup before applying checked-in migrations with `npx prisma migrate deploy`.
4. Optionally load reference data with `npm run db:seed`.
5. Start the app with `npm run dev`.

The Neon integration scripts require a dedicated isolated test project. Read the Neon setup guide before using any database integration command. Do not point those scripts at production.

## Common commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Check TypeScript |
| `npx prisma validate` | Validate the Prisma schema |
| `npm run build` | Generate Prisma Client and make a production build |
| `npm run test:offline` | Run the offline API/browser suite |

## Documentation

- [Complete system documentation](docs/CAREERFORGE_SYSTEM_DOCUMENTATION.md)
- [Repository cleanup record](docs/REPOSITORY_CLEANUP_REPORT.md)
- [Neon setup and authentication](docs/NEON_SETUP.md)
- [Engineering audit and verification history](docs/ENGINEERING_AUDIT.md)
- [Current dependency security audit](docs/DEPENDENCY_SECURITY_AUDIT.md)
- [PWA implementation notes](docs/PWA_IMPLEMENTATION_AUDIT.md)
- [Browser testing guide](BROWSER_TESTING_GUIDE.md)
- [Recorded test results](TEST_SUMMARY.md)
- [Asset attribution](public/landing/IMAGE-CREDITS.md)

See the system documentation for route inventory, modules, database model groups, authentication and data flows, environment variable purposes, testing limitations, and source references.

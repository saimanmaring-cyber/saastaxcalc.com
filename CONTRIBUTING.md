# Contributing

Thanks for contributing to SaaSTaxCalc ECM. Keep changes focused, tested, and free of secrets or personal data.

## Local setup

Use the Node.js version in `.nvmrc` (`22`):

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Before opening a pull request

Run the checks CI expects:

```bash
npx tsc --noEmit
npm run lint
node --test tests/*.test.cjs
```

- Keep server-only secrets out of `NEXT_PUBLIC_*` variables and out of git.
- Do not commit prospect lists, personal emails, local absolute paths, or temporary Supabase config files.
- Keep pull requests scoped to one logical change and describe how you tested it.
- Report security issues privately using the process in [SECURITY.md](./SECURITY.md).

# ClawRouter

DeepSeek-only smart LLM router for autonomous agents. Local routing chooses between DeepSeek V4 Flash and DeepSeek V4 Pro, with an `auto` model ID for cost-aware selection.

## Commands

```bash
npm install              # install dependencies
npm run build            # compile with tsup
npm run dev              # watch mode
npm test                 # run vitest
npm run typecheck        # type checking
npm run lint             # eslint
npm run format           # prettier
```

## Project structure

```
src/
├── index.ts             # Library entry point
├── cli.ts               # CLI entry point
├── models.ts            # Model registry and scoring
├── config.ts            # Configuration
├── errors.ts            # Error classification
├── logger.ts            # Logging
├── journal.ts           # Request journaling
├── dedup.ts             # Request deduplication
├── fs-read.ts           # Filesystem reading
├── compression/         # Request/response compression
├── direct-proxy.ts      # Local OpenAI-compatible DeepSeek proxy
├── provider.ts          # OpenClaw provider registration
└── router/              # Local routing classifier and strategy
```

## Key dependencies

- `openclaw` — optional peer dependency for plugin integration
- `vitest` — test runner
- `tsup` — ESM build pipeline
- `typescript-eslint` — linting

## Conventions

- TypeScript strict mode, ESM
- Build with tsup, test with vitest
- Lint with eslint, format with prettier
- Node >= 20
- MIT license
- npm registry: `@blockrun/clawrouter`
- 15-dimension scoring for model routing (all local, < 1ms)

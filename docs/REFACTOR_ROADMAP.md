# Refactor Roadmap

## Phase 1: Foundation

- Add project standard and check scripts.
- Keep runtime behavior unchanged.
- Make it easy to verify each future move.

## Phase 2: Backend Module Normalization

Work one module at a time:

1. identity
2. post
3. feed
4. search
5. admin
6. civic
7. plugin
8. media

For each module:

- align file names
- keep route path unchanged
- keep controller thin
- move business rules to service
- move Prisma access to repository
- run backend checks

## Phase 3: Frontend Feature Architecture

Move code into feature slices:

1. auth
2. post composer and interactions
3. feed
4. profile
5. search
6. admin
7. settings
8. algorithm studio

Target pattern:

```text
features/auth/
  api/
  model/
  ui/
  index.ts
```

## Phase 4: Quality Gate

- Remove unused imports.
- Add smoke tests.
- Add API response contract tests.
- Add `.env.example` parity checks.
- Add dependency audit list, but do not run breaking upgrades blindly.

## Phase 5: Scale Readiness

- Queue/background jobs for email/media work.
- Pagination and cursor policy for feed/search/admin tables.
- Observability: request id, structured logs, health/readiness checks.
- Rate limit policy per endpoint group.
- Admin audit log for destructive actions.

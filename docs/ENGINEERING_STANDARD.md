# Arteo Engineering Standard

Goal: keep Arteo easy to grow like a serious social product while staying simple enough to maintain.

## Product Shape

Arteo is a single-server social network. The codebase should optimize for:

- fast feature delivery
- clear ownership by domain
- safe database changes
- predictable API contracts
- readable UI feature boundaries
- boring, repeatable deployment

## Architecture Principles

1. Domain first

Code should be grouped by product domain, not by random file type. Examples: identity, posts, feed, search, admin, media, plugins.

2. Thin routes/controllers

HTTP handlers validate input, call services, and return responses. Business rules live in services. Database access lives in repositories.

3. Stable API contracts

Frontend should consume typed service functions. Backend response shape should stay camelCase at the frontend boundary.

4. One server, one source of truth

No federation, node switching, localhost deployers, or hidden multi-server paths in product code.

5. Refactor in slices

Move one feature at a time, verify, then continue. Avoid giant rewrites that make bugs impossible to isolate.

## Target Backend Shape

```text
backend/
  src/
    app/              # express app bootstrap and route mounting
    config/           # env, prisma, registry
    core/             # errors, base classes, shared helpers
    infra/            # cache, email, logging, storage, socket, security
    middleware/       # HTTP middleware
    modules/          # product domains
      identity/
        identity.routes.js
        identity.controller.js
        identity.service.js
        identity.repository.js
        identity.validation.js
      post/
      feed/
      search/
      admin/
      civic/
      plugin/
      media/
    shared/           # cross-domain constants/events/types
    utils/            # generic utilities only
  prisma/
  libs/
```

## Target Frontend Shape

```text
frontend/
  src/
    app/              # router, providers, app shell
    shared/           # UI primitives, hooks, utils, API client
    entities/         # User, Post, Algorithm shared model/UI
    features/         # login, register, create-post, follow, react, admin-db
    pages/            # route composition only
    widgets/          # larger page sections: feed, sidebar, profile header
    services/         # temporary compatibility layer during migration
```

## Migration Order

1. Stabilize contracts and scripts.
2. Backend: normalize naming inside each module without changing endpoints.
3. Frontend: move UI by feature, starting with auth, post, profile, search, admin.
4. Add tests for critical flows: login, register, create post, feed load, profile load.
5. Add CI-style checks: backend syntax, Prisma validate, frontend build.
6. Reduce dependencies and remove unused imports after features are stable.

## Naming Rules

- Backend files use one convention per module: `*.routes.js`, `*.controller.js`, `*.service.js`, `*.repository.js`, `*.validation.js`.
- Frontend components use PascalCase.
- Hooks start with `use`.
- Services end with `.service.ts`.
- No new files named `old`, `backup`, `test2`, `final`, `copy`, or `temp`.

## Definition Of Done

A change is done only when:

- app still starts
- build/check command passes
- no dead route or deleted import remains
- README or docs are updated if structure changed
- feature behavior is unchanged unless intentionally changed

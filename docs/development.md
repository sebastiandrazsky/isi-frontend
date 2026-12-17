# Developing isi-frontend

## Deployment

The site is deployed on Vercel at https://isi.internationalsovereignty.org, and
https://isi-frontend.vercel.app redirects there.

The deployed site still points at the API's Railway deployment,
https://isi-backend-production.up.railway.app, which answered every
request with a 404 when checked in December 2026. The live pages
therefore show error panels quoting that 404 where the scores should
be. A local backend works, as the README's Usage section describes.

## Install

The site needs Node.js 20.9 or later, the minimum for Next.js 16. The
tests need 20.19 or later because Vitest runs on Vite 8 here. CI uses
Node 20.

The flag is there because `package-lock.json` is broken: a merge cut the
`@vitest/coverage-v8` entry off partway, so the file is not valid JSON.
npm then resolves versions from `package.json` on its own, and on npm
10.9 that fails with `Cannot read properties of null (reading 'edgesOut')`.
`--legacy-peer-deps` skips peer dependency resolution, which gets past
it. The install rewrites `package-lock.json`. `npm ci` refuses the broken
file outright.

## Environment and API access

- `NEXT_PUBLIC_API_URL` is the backend base URL. `src/lib/api.ts`, which
  the server-rendered pages use, throws if it is missing; `/compare` and
  `/simulation` fall back to `http://localhost:8000`. Next.js inlines it
  into the browser bundle at build time, so set it before `npm run build`.
- `BACKEND_URL` is read on the server by the `/api/scenario` route.
  Without it, simulation requests get a 500.
- `UPLOAD_SECRET` is the bearer token for `POST /api/research/upload`,
  which saves a PDF into `public/research/` under the file name that
  `src/lib/papers.ts` gives its paper ID. Without it the route returns 503.

The Content-Security-Policy in `next.config.ts` only lets the browser
connect to its own origin, the Railway API URL and Microsoft Clarity.
`/compare` and `/simulation` fetch `/isi` from the browser, so with a
local backend those two pages show an error until you add the backend's
URL to `connect-src`. The backend's CORS allowlist already includes
`http://localhost:3000`. Every other page fetches on the server and works
as is.

## Pages and routes

The home page, the country and axis pages, `/methodology`, `/releases`,
`/eu-aggregate` and `/analysis/eu` are server components. They fetch from
the backend through `src/lib/api.ts` and revalidate every 300 seconds.
`npm run build` prerenders them, including one page per country (27) and
per axis (6), and Next.js regenerates each one at most every five minutes
after that. Text-only pages such as the FAQ make no API calls.

The simulation tab posts to `/api/scenario`. That route checks the body
with zod (a two-letter country code, each adjustment between -0.3 and
0.3, at most 4 KB) and forwards it to `POST /scenario` on the backend.

The map is drawn with d3-geo from `public/eu27.topo.json`, which
`node scripts/generate-eu27-topo.mjs` rebuilds. The script downloads
Natural Earth's 1:10m country borders from GitHub and keeps the 27
member states. It drops any polygon whose vertex mean falls outside a box
around Europe (26°W to 45°E, 34°N to 72°N), which removes the overseas
territories and the Canary Islands, then simplifies the outlines.

`/api/export/csv` and `/api/export/json` serve the full dataset as file
downloads. `/api/data/isi` returns the same data, and
`/api/data/country/[code]` returns one country; both give JSON by default
and CSV with `?format=csv`. `/api/health` returns 200 when the
backend's `/` answers OK and 503 otherwise, with the round trip time in
`latency_ms`.

## Tests, lint and CI

Unit tests use Vitest and live in `src/lib/__tests__/` and
`src/__tests__/`: 236 tests in 9 files.

`npm test` passes. `npm run lint` reports two errors: a plain
`<a href="/">` in `src/app/global-error.tsx` where the Next.js rule wants
`<Link>`, and a `let` that should be `const` in
`src/components/ThemeProvider.tsx`. `npm run test:coverage` measures
`src/lib` only and exits non-zero, because line coverage there is 60%
against the 85% threshold set in `vitest.config.ts`.

CI (`.github/workflows/ci.yml`) runs `npm ci`, lint and the unit tests on
Node 20, then builds the site against the Railway API URL. With the
broken lockfile and the lint errors it cannot pass, and every run
recorded on GitHub has failed.

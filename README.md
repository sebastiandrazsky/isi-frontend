# isi-frontend

The Next.js site for the International Sovereignty Index (ISI), deployed on Vercel at https://isi.internationalsovereignty.org.

ISI scores how concentrated each EU-27 member state's foreign suppliers are on six axes: financial, energy, technology, defense, critical inputs and logistics. The scoring lives in [isi-backend](https://github.com/sebastiandrazsky/isi-backend), a FastAPI service that returns JSON. This site turns that JSON into an EU map, a page for every country and every axis, a comparison view, and CSV and JSON downloads. Each country page also has a simulation tab where you shift axis scores and get the recomputed composite back.

## Install

Node.js 20.19 or later for the tests. The site alone runs on 20.9.

```bash
npm install --legacy-peer-deps
```

A merge cut `package-lock.json` off partway, so `npm ci` refuses it and a plain `npm install` fails on npm 10.9. The flag gets past that, and the install writes a new lockfile.

## Usage

Start isi-backend with `make dev` (port 8000), then put this in `.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:8000
BACKEND_URL=http://localhost:8000
```

```bash
npm run dev      # http://localhost:3000
npm run build
npm start
```

`/compare` and `/simulation` fetch from the browser, and the Content-Security-Policy in `next.config.ts` only allows the Railway API. Add your backend's URL to `connect-src` to use those two pages locally. [docs/development.md](docs/development.md) covers the environment variables and the API routes.

## How it works

Most pages are server components that fetch from the backend through `src/lib/api.ts`. The build prerenders one page per country and per axis, and Next.js regenerates each at most every five minutes. The simulation tab posts to `/api/scenario`, which checks the request with zod and forwards it to the backend's `POST /scenario`. The map is drawn with d3-geo from `public/eu27.topo.json`, which `scripts/generate-eu27-topo.mjs` builds from Natural Earth's country borders.

## Tests

```bash
npm test
```

There are 236 Vitest tests in 9 files. [docs/development.md](docs/development.md) covers lint, coverage and CI.

## License

All rights reserved; there is no license file. The site's press page states that ISI data and publications are released under CC BY 4.0.

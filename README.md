# Alder Salon — single-chair queue

A fictional walk-in and appointment desk for the Astha IT Technical BA assessment. Node.js 24, semantic HTML, CSS and browser JavaScript. Zero production npm dependencies.

## Deploy from GitHub to Vercel

1. Extract the ZIP first. Upload its **contents** into the root of the GitHub repository. At the top level you should see `api/`, `public/`, `lib/`, `package.json` and `vercel.json`. Commit the files. Keep the app repository public for the assessment.
2. In Vercel, import the repository. Use **Other** as the framework, repository root as the project root, Node **24.x**, and the supplied `vercel.json`. No frontend build command is needed.
3. Provision an **Upstash Redis** database and connect it to this project, or add the database REST URL and **write-capable** REST token as server-side Vercel environment variables. The handler accepts either `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` + `KV_REST_API_TOKEN`. Enable them for Production and any preview you intend to test. Never prefix them with PUBLIC or place them in source.
4. Deploy (or redeploy after adding environment variables). Open the production URL without a Vercel login. If a login is required, review Deployment Protection. Use the production URL as the assessment link.
5. Open **Open customer board** and use that link for a second browser/device. Each new reception browser gets an isolated fictional desk. Navigating directly to the root in another browser creates a new demo desk.

Upstash setup: https://upstash.com/docs/redis/quickstarts/vercel-functions-pages-router  
REST API: https://upstash.com/docs/redis/features/restapi

## Run locally

With Node.js 24 installed, run `npm start` and open http://localhost:3000. No dependency installation required. Local state persists in `.queue-data.sqlite`. With Redis environment variables configured the local server uses the production adapter instead. Run `npm test` for the 15 dependency-free checks. The source includes an optional separate Chromium walkthrough in `test/browser.cjs` for environments with Playwright and Chromium installed.

## Queue contract

One chair, direct check-in, ten minutes per visit. Times are server timestamps; appointment fields use the receptionist’s device timezone. A walk-in qualifies on arrival. A booked guest qualifies at the later of the slot and check-in. Sort by eligibility, give appointments exact ties, then use token number. An unarrived guest never blocks service. Finishing and calling are separate explicit actions. Being ready earlier gives precedence even when an appointment subsequently becomes due.

Each estimate starts at the later of now or the active visit’s projected finish. For each checked-in guest in order, estimated start = later of that cursor or the guest’s eligibility; advance the cursor by ten minutes. Show minutes rounded up. An unchecked appointment has a provisional estimate assuming check-in at its slot (or now, if late), with no guaranteed position. Other unarrived bookings are excluded from that individual projection. In-progress service is never automatically completed. An overdue visit makes the estimate optimistic.

## Data and consistency

Browser storage holds only a random staff capability key. The customer link carries its SHA-256 identifier; public responses omit names and staff keys. Each active view polls every five seconds. The API ranks and validates every mutation. Redis atomically compares the previous snapshot and writes the replacement; overlapping requests retry. Action versions prevent stale calls or completions, while request IDs handle recent retries. Demo desks expire 14 days after the most recent write in Redis. There is a 100-waiting-ticket limit per desk. The sample desk is intended for fictional assessment use.

## Verification performed

- 15 Node checks cover FIFO, appointment ties, early/late/missing arrivals, empty/occupied chairs, ETA, duplicate submissions, concurrent updates, read-only public access, HTTP and restart persistence. The Redis REST adapter was checked against a mock HTTP endpoint.
- A Chromium walkthrough exercised two independent browser contexts, verified that customer updates crossed the browser boundary without exposing names, tested both registration types, check-in, finish/call, reload and mobile widths of 360 and 390 pixels.
- Public Vercel deployment and a hosted Redis connection require the owner's project configuration and have not been tested on a live URL.

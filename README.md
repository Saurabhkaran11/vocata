# Vocata

Describe who you need in one sentence. Six AI agents return a shortlist of professionals, each checked against the brief, with a summary and a first message ready to send.

**Live demo:** https://vocata-ruby.vercel.app · **Presentation:** [12 slides, PDF](pitch-deck/vocata-pitch-deck.pdf) · **Demo script:** [two-minute walkthrough](pitch-deck/demo-script.md)

## Presentation

[![Slide 1: Cover: find the right professionals, verified](pitch-deck/slides/01-cover.jpg)](pitch-deck/vocata-pitch-deck.pdf)

The full deck is [`pitch-deck/vocata-pitch-deck.pdf`](pitch-deck/vocata-pitch-deck.pdf). Click any slide to see it full size.

<table>
<tr><td width="50%"><a href="pitch-deck/slides/02-problem.jpg"><img src="pitch-deck/slides/02-problem.jpg" alt="Slide 2: The problem"></a></td><td width="50%"><a href="pitch-deck/slides/03-goal.jpg"><img src="pitch-deck/slides/03-goal.jpg" alt="Slide 3: What we set out to solve"></a></td></tr>
<tr><td width="50%"><a href="pitch-deck/slides/04-solution.jpg"><img src="pitch-deck/slides/04-solution.jpg" alt="Slide 4: The solution"></a></td><td width="50%"><a href="pitch-deck/slides/05-agents.jpg"><img src="pitch-deck/slides/05-agents.jpg" alt="Slide 5: Six agents, one run"></a></td></tr>
<tr><td width="50%"><a href="pitch-deck/slides/06-output.jpg"><img src="pitch-deck/slides/06-output.jpg" alt="Slide 6: What the user gets"></a></td><td width="50%"><a href="pitch-deck/slides/07-design.jpg"><img src="pitch-deck/slides/07-design.jpg" alt="Slide 7: System design"></a></td></tr>
<tr><td width="50%"><a href="pitch-deck/slides/08-stack.jpg"><img src="pitch-deck/slides/08-stack.jpg" alt="Slide 8: The resources"></a></td><td width="50%"><a href="pitch-deck/slides/09-apis.jpg"><img src="pitch-deck/slides/09-apis.jpg" alt="Slide 9: How the APIs are used"></a></td></tr>
<tr><td width="50%"><a href="pitch-deck/slides/10-proof.jpg"><img src="pitch-deck/slides/10-proof.jpg" alt="Slide 10: Where we are"></a></td><td width="50%"><a href="pitch-deck/slides/11-market.jpg"><img src="pitch-deck/slides/11-market.jpg" alt="Slide 11: Who buys it"></a></td></tr>
<tr><td width="50%"><a href="pitch-deck/slides/12-ask.jpg"><img src="pitch-deck/slides/12-ask.jpg" alt="Slide 12: What comes next"></a></td><td width="50%"></td></tr>
</table>

A two-minute demo video script is in [`pitch-deck/demo-script.md`](pitch-deck/demo-script.md). The same deck opens as a web page from `pitch-deck/index.html`. The demo runs on fictional sample profiles; live Glasser data is built but not yet tested. The price and the ask in the deck are proposals. The `pitch-deck` folder is not part of the deployed app.

## Quick start

```bash
cp .env.example .env   # then add your RUNWARE_API_KEY
npm start
```

Open http://localhost:4173. Needs Node 18.17 or later. There are no packages to install.

## Configuration

Set these in `.env` or in your host's environment. Only the first is required.

| Variable | Purpose |
| --- | --- |
| `RUNWARE_API_KEY` | Runs the language model behind the agents and the image model behind the cover. |
| `GLASSER_API_KEY` | Switches from fictional sample profiles to live people data. Create one at https://app.glasser.ai/keys. |
| `ACCESS_CODE` | When set, every search needs this code. Use it on any public deployment so strangers cannot spend your credits. |
| `CONTACT_EMAIL` | Shown on the privacy and terms pages and used by the "Request access" button. |
| `APPROVAL_SECRET` | Optional. Signs the approval for a paid lookup. Defaults to a value derived from the two keys. |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` | Searches allowed per IP per window. Default 12 per 10 minutes. |
| `MAX_CONCURRENT` | Runs allowed at the same time. Default 6. |
| `TRUST_PROXY` | Set to `1` only behind a proxy you control that sets `X-Forwarded-For`. |
| `PORT` | Default 4173 (8080 in the Docker image). |

## Two modes

- **Sample mode** (no Glasser key): profiles are fictional, generated per search, and labelled "Sample" on every card. Source Scout still lists the real Glasser endpoints it would use, with prices, from Glasser's public catalog.
- **Live mode** (Glasser key set): Source Scout searches and inspects Glasser endpoints, builds the request from the endpoint's own schema, and shows the provider, request and price. The lookup runs only after the user approves it. The plan is held on the server and approved by id, so a browser cannot submit its own provider call.

## Agents

| Agent | Job | Runs on |
| --- | --- | --- |
| Brief Analyst | Turns the request into titles, location, must-haves and adjacent titles to exclude | Runware LLM |
| Source Scout | Picks the data endpoint and prices the lookup | Glasser + Runware LLM |
| Retriever | Runs the approved lookup and normalises the response (or generates samples) | Glasser / Runware LLM |
| Verifier | Scores each person 0–100 with evidence and rejects adjacent titles | Runware LLM |
| Dossier Writer | One-sentence summary and a two-sentence outreach opener | Runware LLM |
| Art Director | Cover image for the shortlist: objects and workplaces only, no people | Runware image |

Verifier, Dossier Writer and Art Director run in parallel. Progress streams to the browser over server-sent events.

## What is built in

- **Abuse controls:** optional access code, per-IP rate limit, concurrency cap, 64 KB request limit, upstream timeouts.
- **Security headers:** strict Content-Security-Policy (no inline scripts), frame blocking, `nosniff`, referrer and permissions policies.
- **Data handling:** no database, no cookies, no analytics. Request bodies are never logged; logs hold only time, path, status and duration.
- **Consistent results:** every profile is reshaped to a fixed format and gets exactly one verdict, even if a model skips or mislabels one.
- **Pages:** landing sections, `/privacy`, `/terms`, a 404 page, `/healthz` for uptime checks.

## Deploy

Any host that runs a Node process or a container works.

### Vercel

```bash
vercel link
vercel env add RUNWARE_API_KEY production
vercel env add TRUST_PROXY production   # value: 1
vercel deploy --prod
```

Vercel imports `server.js` and calls its exported handler; `vercel.json` adds the security headers to static files. On Vercel the rate limiter is kept per function instance, so limits are approximate; for strict limits, move that state to a shared store or use the single-container option below. Approvals for paid lookups are signed tokens, so any instance can check them.

### Container

```bash
docker build -t vocata .
docker run -p 8080:8080 --env-file .env vocata
```

Set `ACCESS_CODE` and `CONTACT_EMAIL` before sharing the URL. Behind a load balancer or platform proxy, also set `TRUST_PROXY=1` so rate limits apply per visitor.

Run one instance. The rate limiter lives in memory, so several instances would each keep their own.

## Test

```bash
npm test
```

The suite boots the real server with no keys, so it never calls a paid API.

## Before launch

- **Legal pages are a starting draft.** `/privacy` and `/terms` describe what the code does today. Have them reviewed for your company and jurisdictions before going public.
- **Live mode has not been run against a real Glasser key.** It follows Glasser's published API (`/v1/endpoints/search`, `/v1/endpoints/inspect`, `/v1/runs`). Test it with a small balance first.
- **There are no user accounts or billing.** Access is one shared code. Add sign-in and metering before selling seats.
- **Fit scores are automated judgements, not credential checks.** The interface says so; keep that message if you redesign it.

## Layout

```
server.js        HTTP server, agents and orchestration
lib/core.js      Pure helpers: parsing, result alignment, rate limiter
public/          Page, styles, client script, legal pages
test/            Unit and server tests
```

# Vocata demo video script

A two-minute walkthrough for judges. About 260 spoken words at a normal pace.

- **Live site:** https://vocata-ruby.vercel.app
- **Slides used:** 2 (the problem) and 7 (system design), from [`vocata-pitch-deck.pdf`](vocata-pitch-deck.pdf)

## Shot list

| Time | On screen | Say |
|---|---|---|
| 0:00–0:15 | Slide 2, "Searching by job title finds the wrong people." | "Search for a pediatric nurse by job title and you also get school nurses, neonatal nurses, and people who left the field years ago. Then someone has to open every profile and check it. That checking is the slow part." |
| 0:15–0:25 | The live site's home page. | "This is Vocata. You describe who you need in one sentence, and six AI agents do the checking for you." |
| 0:25–0:50 | Click the example **Tax attorneys in Chicago who advise startups**. Keep the agent list on the left in view while it runs. | "The Brief Analyst turns the sentence into a structured brief. The Source Scout picks a data source from the Glasser catalog. The Retriever pulls profiles. Then three agents run at once: the Verifier scores each person, the Dossier Writer drafts a summary and a first message, and the Art Director generates the cover on Runware." |
| 0:50–1:15 | The finished shortlist. Point at a fit score and its evidence. Click **All**, scroll to a rejected profile. Open one **Outreach draft**. Point at **Export CSV**. | "About eleven seconds later, here is the shortlist. Every person has a fit score and the evidence behind it. The near-misses are not hidden: this one was rejected, and it says why. Each match comes with a first message ready to copy, and the whole list exports to a spreadsheet." |
| 1:15–1:30 | Type `asdf qwer zxcv` in the search box and press Enter. | "It also knows when not to answer. Nonsense, or an attempt to override its instructions, gets a hint instead of a made-up list." |
| 1:30–1:50 | Slide 7, "One request, start to finish." | "Under the hood it is one small Node.js function on Vercel with no installed packages. It calls two services: Runware for the language and image models, and Glasser for people data. Any paid data lookup shows its price first and waits for a click." |
| 1:50–2:00 | Back to the shortlist, then the cover slide. | "What you saw runs on fictional sample profiles. Live Glasser data is built and is the next thing we test. Vocata: one sentence in, a verified shortlist out." |

## Before you record

- Run one search first so the site is warm, then reload the page.
- Use a browser window about 1280 pixels wide so the agent list and the results sit side by side.
- The number of verified matches changes from run to run. Read the count that is on screen instead of a number from this script.
- Keep a "Sample" badge visible in at least one shot, so it is clear the profiles are fictional.
- If a run takes longer than usual, keep narrating the agents; the list on the left shows each one finishing.

## 45-second cut

Use the second, fourth and last rows only: the one-line promise, the finished shortlist with its evidence, and the closing line. Start the search before you begin recording so the shortlist is already on screen.

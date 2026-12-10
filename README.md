# Kaarya: government paperwork explainer (Sinhala / Tamil / English)

Photo of a government letter -> black out personal numbers on the device -> Gemini reads it ->
plain-language explanation + checklist in 3 languages, grounded in a verified dataset (data/services.json).

## Run (no npm install needed, Node 18.11+)
1. Open `.env`, replace PASTE_YOUR_KEY_HERE with your Gemini key (no quotes).
2. `npm start`  then open http://localhost:3000
3. Check http://localhost:3000/api/health (keySet must be true) and /api/test (working must be true).

## Pages
/ landing | /app.html explain a document | /services.html find a service | /talk.html ask Kaarya
/form.html form helper | /documents.html history | /settings.html accessibility

## Structure
src/server.js (HTTP server + API), src/lib/gemini.js (Gemini REST), src/lib/env.js, src/lib/services.js,
data/services.json (facts), public/ (pages, css, js), scripts/translate.js (npm run translate)

## Privacy
Blur is burned into the pixels on the device before upload. The server keeps the image in memory for one
request and never writes or logs it.

## Deploy
Render/any Node host: Start command `npm start`, no build command, set GEMINI_API_KEY in the host's environment.
Or use the Dockerfile (Cloud Run).

## AI tools used to build this
(list every tool: Gemini API, AI Studio, Antigravity, Claude, etc.)

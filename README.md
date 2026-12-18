# Kaalnadai Bazar

India's Trusted Livestock Marketplace. Buyers and sellers never meet: the admin mediates every deal.

The website is a React page. The backend is Google Apps Script. The database is a Google Sheet, and photos and videos are kept in Google Drive. There is no server to run and nothing to host.

## How it fits together

- `src/` the React screens (Tamil first, English on a button).
- `src/api.gas.js` the one file that talks to Google (`google.script.run`).
- `src/demo.js` the same functions with sample data, for trying the screens without Google.
- `apps-script/` the backend (`*.gs`) and the built page (`App.html`). See `apps-script/README.md`.
- `test/gas/` the tests. They run the real backend code against a pretend Google.
- `tools/e2e-gas.mjs` optional browser test (needs Playwright).

## Everyday commands

    npm install
    npm test            runs all tests
    npm run build       builds apps-script/App.html
    npm run preview     builds a demo page with sample animals (preview/index.html)
    npm run dev         the demo on http://localhost:5173 while you change screens

## Putting a change on Google

1. `npm test` then `npm run build`.
2. Copy the changed files from `apps-script/` into the Apps Script project (or run `clasp push` in that folder).
3. In Apps Script: Deploy > Manage deployments > Edit > New version > Deploy.

## First-time setup of the Google side

1. Make an Apps Script project and add the files from `apps-script/`.
2. In Project Settings > Script Properties, add `ADMIN_PASSWORD` (8 or more characters, typed by you only) and optionally `HASH_ROUNDS` = 300.
3. Run `setup` once in the editor. It makes the Sheet and the Drive folder, hashes the admin password and then deletes the typed copy.
4. Run `checkSetup`. Every line should say OK.
5. Deploy > New deployment > Web app: Execute as Me, Who has access: Anyone.

## Safety

- No passwords or keys are in this repository. They live in Script Properties.
- Passwords are stored only as hashes. Sign-in tokens are signed and expire.
- Photos and videos stay private in Drive until the admin approves the animal.
- Buyers and sellers cannot see each other: they only talk to Kaalnadai Bazar.

## History

Version 1 used Node.js, Express and SQLite. It is kept in git under the tag `sqlite-final`.

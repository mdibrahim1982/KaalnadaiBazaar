# Kaalnadai Bazar on Google Apps Script

Files in this folder go into one Apps Script project (script.google.com), bound to nothing: the project makes its own Sheet and Drive folder when you run `setup`.

- `*.gs` backend code. `appsscript.json` is the project settings (turn on "Show appsscript.json" in Project Settings).
- `App.html` the real website. Made by `npm run build:gas`. Do not edit by hand.
- `Index.html` plain test page. Open the web address with `?page=test` to see it.

Passwords and keys live only in Script Properties (Project Settings). Nothing secret is in these files.

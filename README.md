# BizHackathon scoring

The app that evaluators and admins use at BizHackathon3, United International University, January 5 to 11, 2027.

- **Open it in a browser:** https://grht01.github.io/bizhackathon-app/
- **Android app (Android 6 or newer):** [BizHackathon.apk](https://grht01.github.io/bizhackathon-app/BizHackathon.apk)

You need an access code from an organizer. There are no names, codes, scores or grades in this repository. They stay in the event's private database, which checks every request.

## Files

| File | What it does |
|---|---|
| `index.html`, `start.js`, `core.js` | Page, start-up, server calls and dialogs |
| `icons.js` | The icons, so nothing loads from another site |
| `evaluator.js` | Sign in, home and scoring screens |
| `admin.js` | Overview, live event, results, rubric, people and settings |
| `tools/app.src.css` | Styles. Run `python3 tools/build_css.py` after a change |
| `sw.js` | Keeps a copy on the phone so the app opens without internet. Change the version in it with each release |
| `config.js` | Public address and public key of the database |

There is no build step apart from the styles. A push to `main` updates the website, and the Android app shows the same website.

Font: Inter (SIL Open Font License). Icons: Lucide (ISC). QR codes: jsQR (Apache 2.0) and qrcode-generator (MIT).

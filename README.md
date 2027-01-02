# FresherDesk — career workspace prototype

This is actually a product prototype of which i am planning to build fir nourishing my skill.

A private, local-first React + Node.js prototype for job seekers and working developers.
It is a reference implementation, not a finished multi-user SaaS product. No subscription to ChatGPT is required.

## Run on your computer

1. Unzip the project into a folder on your PC. Use a current Node.js LTS (Node 22.12+ or 24 recommended).
2. On Windows, double-click `Start_FresherDesk.bat`, or open a terminal in the folder and run:

   ```sh
   npm ci
   npm run build
   npm start
   ```

3. Visit **http://127.0.0.1:4173**. Keep the terminal running. Only this computer can access it.
4. In **Settings → Restore a private backup**, choose the separate private backup file if supplied. Confirm the replacement. This restores your profile, CV, history, leads, templates and skill plan. It is not part of the source code.
5. To stop the app, press Ctrl+C in the server terminal. Your data is stored locally in `data/career.json`. To update the UI, rebuild with `npm run build` and restart.

## What works

* Job post parser: paste an advertisement and extract email candidates, labelled role/company/location, qualification/skill lines and pay. Review the extracted data.
* Composer: select a template, edit the opening and choose a PDF CV. A real HTML details table and signature are generated. Review the preview, then confirm the exact send.
* CV vault: upload, label, download and select PDF versions. The simple CV builder uses the editable profile and browser Print / Save as PDF.
* Application tracker:  filter/search, record or update submissions, status and evidence, CSV export. Follow-ups produce copyable text for the original Gmail thread and a count you log after sending.
* Saved opportunity pipeline: official job-board links and editable saved leads. It does not scrape live job boards or apply automatically without your click.
* Learning planner: skill goals, progress/status, target dates, study windows and daily planned/actual activity, topic notes, current/longest streak. A study day counts only with real logged activity.
* Local backup: export/import all data and CVs. Gmail password is not in a backup.

## Direct Gmail sending (optional)

This is the one external action. Setting it up does not send mail, and the app never sends on a schedule.
Google recommends OAuth ("Sign in with Google") for production apps. For this **personal local prototype only**, if your Gmail account supports app passwords, enable 2-Step Verification and create a unique app password at https://myaccount.google.com/apppasswords (see https://support.google.com/accounts/answer/185833). Enter it **only in the local app's Settings**; do not share it in chat, commit it, or enter your normal Gmail password. The connection test uses TLS and sends no test email. The password remains only in server memory until disconnect/restart. If app passwords are unavailable, use the preview and manually compose/review the message in Gmail instead; do not lower Google account security.

Once connected, explicitly review the recipient, role, text and chosen CV, tick the review checkbox and confirm sending. The server uses Nodemailer over TLS to Gmail. It blocks same-company/exact-role duplicates, records attempts before transmission, and adds a submitted application only after SMTP reports recipient acceptance. Acceptance is not inbox delivery or a recruiter reply. If a send fails or is uncertain, check Gmail Sent before resolving the attempt; do not retry blindly. **A live external send has not been tested**, because no recipient or credentials were authorized for test sending. The included automated test verifies the generated MIME message and attachment using a local stream transport.

## Optional free AI on your own computer

Templates work instantly without any AI account. To use AI-assisted drafting, install Ollama from https://ollama.com/download and download a small local model available for your hardware (for example, `ollama pull qwen2.5:3b` if listed in the Ollama library). The first download uses internet/storage. Run Ollama, use “Check free local AI,” and choose a downloaded model. The server calls your local Ollama daemon at `127.0.0.1:11434`. No paid model key, CV, resume PDF or contact info is sent to any cloud AI service. Only job text and the factual profile fields needed for the paragraph go to the local model. Model suggestions may be inaccurate; verify every claim. If Ollama is unavailable, use templates.

## Source structure

```
src/main.jsx       React pages, components, forms, preview
src/jobParser.js   Pure parsing and streak helpers
src/style.css      Responsive layout and print style
server.mjs         Node HTTP API, local persistence and safety checks
mail.mjs           HTML table, validation, MIME/SMTP transport
tests/             Local unit and HTTP integration tests
data/              Private local data (ignored; never upload)
```

Run `npm test` for automated tests. This is not production authentication; the server binds to localhost, validates Host/Origin and uses a request token, but there are no multiple-user accounts. Do not expose the server publicly or use a tunnel without authentication, rate limiting, per-user access control, encrypted secret storage, consent and abuse protections. For a full multi-user production project, use a database with ownership checks, OAuth, a proper mail sending policy, a narrow confirmation flow, verified sender identity, privacy policy, input validation and deletion/export controls.

## Rebuild as your own portfolio project

Start a **new React project** and recreate the interface incrementally rather than copying the whole prototype. Use synthetic application data and a made-up CV in screenshots and a public repository. Keep real backup/CVs outside the repo and excluded by .gitignore. Be honest about which code you wrote yourself. Start with job parser, controlled application form, template preview and local tracker, then build Node API endpoints as your Node learning progresses. The separate day-by-day learning guide has milestones and tests.

## Private hosted mode
See CLOUD_DEPLOYMENT.md for the authenticated Render + Supabase deployment. Never expose local mode publicly.

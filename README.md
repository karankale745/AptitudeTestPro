# Aptitude Test Pro — Flask + SQLite

## Run on Windows
1. Extract the ZIP to a normal folder (not inside the ZIP preview).
2. Install Python 3.10+ and ensure the Python launcher `py` works in Command Prompt.
3. Double-click `run_windows.bat`.
4. Open `http://127.0.0.1:5000` in Chrome or Edge.

The first launch creates a local SQLite database and installs the Python dependencies. Keep the terminal window open while using the site.

## Accounts (first launch)
- Admin: `admin@aptitudetestpro.com` / `Admin@123`
- Demo student: `student@aptitudetestpro.com` / `Student@123`

Students can register and sign in with email/password from the Student Login page. Google Sign-In is also supported after you configure a Google OAuth Web Client ID in `.env` as described below. Email/password accounts are stored in the local SQLite database using PBKDF2 password hashes. Change the default admin password and set a long random `SECRET_KEY` in `.env` before deploying outside your own computer. `.env.example` contains the available settings.

## Included features
- Student registration, login, logout and session-protected student APIs.
- Student dashboard statistics, recent attempts, results, analytics category data and leaderboard data.
- Online timed tests, next/previous navigation, answer clearing, review marking, question palette, server-side scoring and automatic timeout submission.
- Question bank CRUD, manual question creation, duplicate detection, Gemini JSON upload/paste and text-based PDF extraction when an answer key is detectable.
- Admin test creation, activation, deletion and optional question assignment through the API; tests otherwise select questions from the relevant category / bank.
- Question-wise answer review and explanations on the result page for newly submitted attempts.
- SQLite database is created locally and persists between launches.

## Important operating notes
- The starter database contains 10 sample questions. A 25/50/100 question test needs at least that many questions in the bank or assigned to the test; add/import more questions in Admin before creating a full-length test. The app will use the number of available questions if the bank has fewer than the requested count.
- PDF import supports text-based PDFs with clearly formatted A-D options and detectable answer keys. Scanned/image PDFs require OCR and are not supported by this build. Review imported questions before using them in an exam.
- Gemini import does not call an external AI API. Generate JSON in Gemini and import the JSON file or paste its contents.
- The student portal uses a signed-in student account. Old demo history from earlier versions is not migrated to a real student account.
- Browser automation across every device/browser has not been completed. Test locally before public deployment. This build does not yet provide email OTP verification or forgotten-password email reset. Production deployment should add HTTPS, CSRF protection, rate limiting, email verification/password reset and a production WSGI server.

## Google Sign-In setup (optional)
1. Open Google Cloud Console: https://console.cloud.google.com/ and create/select a project.
2. Configure the OAuth consent screen and create an OAuth Client ID of type **Web application**.
3. Add both exact local origins `http://127.0.0.1:5000` and `http://localhost:5000` under **Authorized JavaScript origins**. Add your production HTTPS origin too when deploying.
4. Copy the Web client ID into `.env` as `GOOGLE_CLIENT_ID=...` (do not use an Android/iOS client ID or client secret here).
5. This package already has the supplied Web Client ID configured in `.env` and `.env.example`. Restart `run_windows.bat`. The Google button should appear on the Student Login page. If you already have an older `.env` file, update its `GOOGLE_CLIENT_ID` line with the value in `.env.example` (the launcher does not overwrite an existing `.env`).

Google sign-in verifies the ID token on the Flask server and uses the verified Google email to create or access the matching student account. Google sign-in requires internet access. Email/password registration and login work without Google configuration.

## Configuration
Copy `.env.example` to `.env` (the Windows launcher does this on first run) and set:
- `SECRET_KEY`: long random secret
- `ADMIN_EMAIL`: initial admin email (used only when the database is first created)
- `ADMIN_PASSWORD`: initial admin password (used only when the database is first created)
- `COOKIE_SECURE=1` only when served over HTTPS
- `GOOGLE_CLIENT_ID`: Google OAuth Web Client ID; required only for Google Sign-In


## Public home page and student sign-in
- Opening `/` shows a public SEO-friendly test catalogue. Active test names, descriptions, question counts and durations are loaded from the database.
- Selecting **Start Test** stores the selected test and opens student sign-in. After email/password or Google sign-in, the selected test starts automatically.
- Student login page has a centered Google sign-in button, larger registration toggle and no admin-login link. Admin access remains available at `/admin.html`.
- Google Identity Services uses `GOOGLE_CLIENT_ID` only. No client secret is required for this ID-token flow.
- Public test catalogue is read-only; starting an attempt still requires student authentication.


Homepage v21 integration: the detailed homepage is served at `/` by Flask from `landing.html`. Its CSS is isolated in `homepage.css` so dashboard, test, result and admin styling in `style.css` is preserved. Test cards load from `/api/tests` and require login before starting. Mobile navigation and responsive sections are included.


## Question JSON upload fields
Each object in the `questions` array must include `question`, `category`, `difficulty`, `options`, and `answer`. `difficulty` must be `Easy`, `Medium`, or `Hard`. Optional fields are `topic`, `explanation`, and `marks`. The importer preserves each question's own category and difficulty; it does not replace them with the overall test type. See `question_upload_template.json` for a ready-to-edit example.

## Live dashboard data
Admin dashboard totals, the last-seven-days attempts graph, category distribution, and question-level distribution are calculated from the active SQLite database. Student dashboard totals and question-bank category/level counts are loaded from API data. Student category and level analytics use questions included in that student's submitted attempts. Empty databases display zero or an empty-state message rather than sample metrics.

## Render deployment
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn --bind 0.0.0.0:$PORT app:app`
- Do not set a fixed `PORT` value in Render Environment; Render provides it automatically.
- Set `COOKIE_SECURE=1` on HTTPS production and configure `SECRET_KEY` and `GOOGLE_CLIENT_ID` in Render Environment.
- SQLite on an ephemeral free instance is not persistent. Do not use it for real student records without persistent storage or a managed database.

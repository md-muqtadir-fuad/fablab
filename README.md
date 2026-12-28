# Advanced Fabrication Lab, BUET

A responsive Next.js application for public lab information, member accounts, equipment booking, service enquiries, private design-file uploads, staff approval, and website content management.

## Production architecture

- Firebase App Hosting runs the Next.js application.
- Firebase Authentication manages password accounts.
- Cloud Firestore stores profiles, bookings, slot locks, service requests, rate limits, and CMS content.
- Cloud Storage stores private STL, STEP, STP, DXF, and PDF attachments.
- Secure HTTP-only Firebase session cookies authenticate server-rendered pages and API routes.
- The staff page at `/admin` contains both request review and a Firestore-backed CMS. No separate CMS service is required.

The application uses server-side Firebase Admin access. Firestore and Storage client rules deny all direct browser access.

## Local setup

Requires Node.js 22 or newer.

1. Copy `.env.example` to `.env.local`.
2. Create a Firebase project and enable the Blaze plan. Low-traffic usage can remain within Firebase's no-cost allowances.
3. Enable **Email/Password** under Firebase Authentication > Sign-in method.
4. Create a Firestore database in Native mode.
5. Create the default Cloud Storage bucket.
6. In Firebase project settings, copy the project ID, Web API key, and Storage bucket into `.env.local`.
7. For local server access, generate a private key under Project settings > Service accounts and copy its `client_email` and `private_key` into `.env.local`.

Keep the private key on one quoted line with `\n` characters, as shown in `.env.example`. Never commit `.env.local` or a downloaded service-account JSON file.

```sh
npm install
npm run dev
```

Open <http://localhost:3000>.

## Staff setup

Set these values in `.env.local`:

```dotenv
ADMIN_EMAILS=staff@example.edu
ADMIN_EMAIL=staff@example.edu
ADMIN_PASSWORD=a-long-unique-password
ADMIN_NAME=FabLab Staff
```

Then create the account:

```sh
npm run admin:create
```

`ADMIN_EMAILS` controls staff authorisation on the server. The account must also carry the protected Firebase `admin` custom claim; the script creates its Authentication record, claim, and Firestore profile. Requiring both prevents a directly created Firebase account from gaining staff access merely by using a listed address. Public registration also refuses addresses listed in `ADMIN_EMAILS`.

## Content management

Authorised staff can open `/admin` and edit the Explore, Make, Learn, Research, Facilities, Training, Collaborate, About, Accessibility, Privacy, and Terms pages. The bundled copy remains the fallback until a page is published from the editor. Published changes are written to `sitePages` in Firestore and appear immediately.

Equipment inventory and project gallery records remain code-managed fixtures in `data/fixtures`. This prevents unverified machine status, rates, and safety data from being published through the general page editor.

## Firebase configuration deployment

Install the Firebase CLI or invoke it with `npx`, sign in, and select the production project:

```sh
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
```

The checked-in rules deliberately deny direct client access because the Next.js server validates ownership and staff access before reading or writing data.

## App Hosting deployment

1. Push the repository to GitHub.
2. In Firebase Console, open App Hosting and create a backend from the repository's `main` branch.
3. Configure the backend environment with `APP_URL` and `ADMIN_EMAILS`. App Hosting normally supplies the Firebase project, Web API key, and default bucket through its system configuration; set `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, or `FIREBASE_STORAGE_BUCKET` explicitly only if the rollout does not receive them.
4. Do not add a service-account private key to App Hosting. The backend uses its managed Google service identity.
5. Add the final App Hosting and custom domains to Firebase Authentication's authorised domains.
6. Deploy the Firestore and Storage rules shown above.

`apphosting.yaml` keeps `minInstances` at zero and caps the backend at two instances to control low-traffic costs. Firebase App Hosting still requires a billing account. Configure Firebase/App Hosting spending controls and Google Cloud budget alerts before launch.

## Important behavior

- Firestore transactions create deterministic slot-lock documents, so simultaneous booking requests cannot reserve the same machine session.
- Cancelling or rejecting a booking releases its slot lock.
- Uploads are private and streamed only after server-side owner or staff authorisation.
- Registration does not grant machine certification. Staff verify training before approving access.
- Anonymous enquiries are stored for staff review and return a reference number to the visitor.
- The application does not send automatic email or SMS messages and does not process payments.

## Verification

```sh
npm run lint
npm run typecheck
npm run build
npm audit --omit=dev
```

The Playwright workflow tests require Java and the Firebase Authentication, Firestore, and Storage emulators. Build the dedicated test output and run the suite with:

```sh
$env:NEXT_DIST_DIR='.next-verify'; npm run build
npm run test:firebase
```

Never run the workflow tests against production because they create accounts and records.

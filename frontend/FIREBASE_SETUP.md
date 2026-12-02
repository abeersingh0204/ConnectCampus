# CampusConnect database: Firebase

CampusConnect will use **Cloud Firestore** for app data and **Firebase Authentication** for student accounts. They are managed by Google and have free plans suitable for an early campus project.

## Firebase in plain language

- A **Firebase project** is the online container for CampusConnect’s services and settings.
- **Authentication** proves who signed in and gives that student a unique user ID.
- **Firestore** is the database. It stores documents (small JSON-like records) inside collections. For example, `profiles/{userId}` is one student's profile and `events/{eventId}` is one event.
- **Security rules** are checks run by Firebase on every database request. They decide which signed-in user can read or change each record.
- The web app config identifies the Firebase project. It is expected to be visible to browser users; the security rules protect the data. Never put service-account private keys in this React app.

## Free tier and email limits

Firebase’s no-cost **Spark** plan currently includes one Firestore database with 1 GiB of stored data, 50,000 document reads per day, 20,000 writes per day, and 20,000 deletes per day. If an app uses up its no-cost quota, Firebase can stop that service until the quota resets. It is free within the published quota, not unlimited.

Firebase Authentication currently allows up to 1,000 verification emails per day and 150 password-reset emails per day on Spark. Signing in with an email and password does not send an email every time. If you choose Google sign-in, sign-in itself also avoids sending a CampusConnect email. These quotas can change, so check Firebase’s [current Authentication limits](https://firebase.google.com/docs/auth/limits) before a large rollout.

## Create your Firebase project

1. Sign in to the [Firebase Console](https://console.firebase.google.com/) with your Google account and create a project named `CampusConnect`.
2. In **Build → Authentication → Get started → Sign-in method**, enable **Email/Password**. You can later add Google sign-in if you prefer.
3. In **Build → Firestore Database**, create a database. Pick a location close to your university; database location is difficult to change later.
4. In **Project settings → General → Your apps**, add a **Web app**. Copy its web config values.
5. Copy `.env.example` to `.env.local` in this `frontend` folder and replace each placeholder with the web app values. Vite reads variables prefixed with `VITE_`.
6. In Firestore’s **Rules** tab, review and publish the rules from `firestore.rules`. Test them with two signed-in accounts before inviting students.
7. Start the app with `npm run dev`. Do not add private service-account keys to `.env.local` or the browser app.

The Firebase CLI config in this folder targets the existing `campusconnect0204` project and uses `firestore.rules`. If the CLI is not signed in, run `npx firebase-tools login` from this folder, then publish with `npx firebase-tools deploy --only firestore:rules`.

## Data shape planned for CampusConnect

| Collection | Document ID | What belongs there |
| --- | --- | --- |
| `profiles` | Firebase user ID | Name, university roll number, course, year, and other profile fields |
| `rooms` | Firestore-generated ID | Activity, date/time, venue, capacity, and `hostUid` |
| `events` | Firestore-generated ID | Club, event details, duty leave, date/time, venue, and `hostUid` |
| `eventRegistrations` | user ID + event ID | Which signed-in student registered for which event |
| `waitlists` | user ID + activity type + activity ID | A student's private waitlist entries |
| `reminders` | user ID + activity type + activity ID | A student's private 30-minute reminders |
| `blocks` | owner ID + blocked student ID | The signed-in student's blocked accounts |
| `reports` | Firestore-generated ID | Private reports about a room or event |

Firebase is installed and the app includes email/password sign-up, email verification, sign-in, password reset, and Firestore-backed profiles and activities. Publish `firestore.rules` in the Firebase Console for the current flows to work. The Firebase CLI config targets `campusconnect0204`; from this folder, a signed-in CLI can publish rules with `npx firebase-tools deploy --only firestore:rules`. Add the deployed Vercel hostname under Authentication → Settings → Authorized domains. In Vercel, set the `VITE_FIREBASE_*` variables from `.env.local`, deploy the `frontend` folder as the project root, and redeploy. `vercel.json` includes the SPA fallback.

Profile pictures are resized to a small WebP image and stored in the student's private Firestore profile, so they sync across devices without enabling Cloud Storage. [Firebase's current Storage policy requires the Blaze plan](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), so this project avoids that service. Reminders are shown in CampusConnect while it is open or the next time a student opens it; they do not use background push notifications. A waitlisted student sees an in-app message when a spot opens and can claim it; spots are not reserved in the background. Reports are stored privately in Firestore; review them from the Firebase Console.

If Firebase is not configured in a production build, CampusConnect shows a configuration error instead of silently displaying sample rooms and events. Sample data is available only in development when Firebase is not configured.

## Package install

Firebase is already installed and recorded in `package.json` and `package-lock.json`. If you need to reinstall dependencies, run:

```sh
npm install
```

# CampusConnect report admin setup

Report access is controlled by Firestore rules. The app cannot grant admin access to a signed-in user.

To enable the Reports tab for an account:

1. In Firebase Console, open **Authentication → Users** and copy the account's **User UID**.
2. Open **Firestore Database → Data** and create a collection named `admins` if it does not exist.
3. Create a document whose document ID is exactly that User UID.
4. Add one field: `enabled` with the Boolean value `true`.
5. Sign out and back into CampusConnect. The **Reports** tab will then appear for that account.

Only an administrator with Firebase Console access should create or remove these documents. Client-side writes to `admins` are denied by Firestore rules. To revoke access, set `enabled` to `false` or delete the admin document.

# CMD Register user manual: changes for build 0.67

Prepared 1 January 2027. The user manual in use is version 0.44 of 4 December 2026 (PDF). This sheet gives the replacement text for the places that describe signing in and first-time setup. Section numbers are those of the 4 December manual. The changes for build 0.64 are in `manual-update-0.64.md`.

## Signing in (the section "Signing in", near the start)

Replace step 2 with:

> Type the sign-in name and the PIN (a number of 6 or more digits) that the Administrator gave you, then tap **Sign in**. An Administrator types a password of 12 or more characters in place of a PIN: tap **Administrator: show the letters keyboard** first.

Replace "After 5 wrong PINs the account is locked for 15 minutes." with:

> After 5 wrong PINs, wait 15 minutes and try again. Wrong tries made on someone else's tablet do not stop you from signing in on a tablet where you have signed in before.

## Section 9.2, First-time setup (page 24)

Replace the whole section with:

> A new database is set up once by running the file server/setup.sql in the SQL editor of Supabase (the hosted database service the app uses). Before running it, replace the words CHANGE-THIS-CODE on the line marked STEP 1 with a setup code of your own, of 12 or more characters. Without that code nobody else can create the administrator account. A database already in use is brought up to date with the server/update files, in order. Do not run setup.sql on it. After a new database is set up:
>
> 1. Open the app and tap **First-time setup (administrator only)**.
> 2. Enter the setup code, your name, a sign-in name, and a password of 12 or more characters, twice. Tap **Create the administrator**.
> 3. This works once only. After an administrator exists, the page refuses further attempts and the setup code no longer works.
>
> **The Administrator's password.** The Administrator can see every record, so the sign-in needs a password of 12 or more characters. Three or four unrelated words are easy to remember and hard to guess. Write it down and keep it in a locked place. An Administrator who still has a short PIN is asked for a new password the next time the Register has a connection. To change it later, open **Settings** and tap **Change my password**. Your other devices then have to sign in again. Workers keep their PINs.

## Section 9.5, Neighbor Groups and Care Group areas (page 26)

Replace "only after the Administrator enters the sign-in PIN again" with "only after the Administrator enters the sign-in password again".

## Section 12, Problems and their solutions

Replace the row "Wrong sign-in name or PIN" with the first row below, and add the other two:

| Problem | Likely cause | What to do |
| --- | --- | --- |
| "Wrong sign-in name or PIN" | A typing error, or the PIN was changed. The message is the same for a wrong name and a wrong PIN, so that it tells a stranger nothing. | Try again carefully. After 5 wrong PINs wait 15 minutes. Ask the Administrator for a new PIN. |
| The Register asks for a new password | An Administrator's sign-in still has a short PIN. | Enter the present PIN, then a new password of 12 or more characters, twice. |
| "A record is too large to be sent" | One record is far larger than any normal one. | The record stays on the tablet and the others are sent. Do not sign out, because signing out removes it. Tell the Administrator. |

## Screenshots

The sign-in page has one new line under the PIN box (the keyboard choice), and first-time setup has one new box (the setup code). The sign-in figure should be replaced when the manual is next rebuilt.

## Tabs and build number (build 0.67.1)

Add where the manual first describes the tabs:

> On a wide screen, such as a computer, the tabs may take two rows and all of them are in view. On a narrow screen, slide the row of tabs sideways to reach the last ones. The build number of the app is shown in **Settings** (Administrator) and on the **Account** tab (other roles).

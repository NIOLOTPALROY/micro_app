# Microfinance mobile app

React Native Android app for employee agents and members. Employees can browse
personal loan applications, review member and loan details, and upload a private
loan-delivery photo for disbursement review. Members can view their own profile,
loan applications, accounts, installments, balances, and payment history.

## Run locally

1. Start PostgreSQL and configure `DATABASE_URL` in the backend's local `.env`
   to a **development database only** (never production). In one terminal:

   ```sh
   cd ../micro_finance_server
   npm run db:migrate
   npm run dev
   ```

   The API listens on port `3001`.
2. Set `EXPO_PUBLIC_API_BASE_URL` in this app's `.env`. Android emulator default
   is `http://10.0.2.2:3001/api`. For a physical phone on the same Wi-Fi, use
   your Mac's LAN IP instead, for example `http://192.168.1.20:3001/api`.
   Find the Wi-Fi IP with `ipconfig getifaddr en0`. Do not use `localhost` or
   `10.0.2.2` on a physical phone. Alternatively, use the HTTPS URL of the
   deployed development API.
3. In a second terminal, start Expo from this directory:

   ```sh
   cd ../android
   npx expo start --lan
   ```

4. Install Expo Go on the Android phone, connect it to the same Wi-Fi as the
   Mac, then scan the QR code shown by Expo. Keep both terminals running while
   testing. If the phone cannot connect, check the Mac firewall and make sure
   port `3001` is reachable on the LAN.

Use an HTTPS API URL for production builds. Local emulator development uses
HTTP to reach the backend on the host machine.

## Sign in and member access

Employees sign in with their work email and password. Members sign in with
their registered mobile number and password. On first use, tap **Member? Set up
access with WhatsApp OTP**, request a code, and choose a password with at least
12 characters. The backend requires a LeminAi-approved authentication template,
`LEMINAI_MEMBER_OTP_TEMPLATE_NAME`, and `MEMBER_OTP_SECRET`; configure these on
the server before member activation.

The app uses the backend's `sessionId` cookie for `/api/auth/me`, protected API
requests, and logout. Member dashboard data is scoped on the server to the
authenticated member. Sensitive KYC, bank, and private file data are excluded.

Employees need `personal_loans.read` to view applications and
`personal_loans.update` to upload delivery proof. The list supports search,
status filters, pull-to-refresh, and pagination. Open an application to review
the member, requested loan, review history, and proof status.

For applications in `Pending Disbursement`, take a photo or choose one from the
gallery. JPEG, PNG, and WebP images up to 10 MiB are accepted. The app requests
the API to upload and verify the image, and the backend stores it in the private
S3 bucket. The phone does not need direct S3 access.

The API base URL can be changed without editing source code by setting
`EXPO_PUBLIC_API_BASE_URL` in the local `.env` file.

## Build an Android APK

The APK's `preview` profile is configured to use
`https://micro.ironcloude.co.in/api`. This HTTPS endpoint returned HTTP 200
during setup verification. Do not use a LAN IP or emulator URL in the APK.
The `EXPO_PUBLIC_API_BASE_URL` value is bundled into the app and is public; do
not put credentials or other secrets in it.

1. Create/link the project with EAS once and log in:

   ```sh
   npx eas-cli@latest login
   npx eas-cli@latest build:configure
   ```

2. Build the installable APK:

   ```sh
   npx eas-cli@latest build --platform android --profile preview
   ```

   EAS prints a build link when it finishes; download the `.apk` and install it
   on the Android phone. The API server must be publicly reachable over HTTPS.

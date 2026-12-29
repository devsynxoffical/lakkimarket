export function renderPrivacyPolicyHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy - Lakki Market</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.65; color: #1f2937; background: #f8f9f6; margin: 0; padding: 24px 16px; }
    .card { max-width: 780px; margin: 0 auto; background: #ffffff; border-radius: 14px; padding: 28px 24px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
    h1 { color: #176B45; margin-top: 0; font-size: 26px; }
    h2 { color: #176B45; font-size: 18px; margin-top: 24px; }
    ul { padding-left: 20px; }
    .muted { color: #6b7280; font-size: 14px; }
    a { color: #176B45; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Lakki Market — Privacy Policy</h1>
    <p class="muted">Last updated: December 2026</p>
    <p>Lakki Market ("we", "our", or "us") operates the Lakki Market mobile application. This Privacy Policy explains how we collect, use, and protect your information when you use our marketplace platform.</p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Account &amp; Profile Information:</strong> Name, email address, and phone number provided when you register via Email/Password, Google Sign-In, or Facebook Login (powered by Firebase Authentication).</li>
      <li><strong>Location Information:</strong> Approximate or precise location (province, district, area, and optional coordinates) to show nearby ads and attach location to your listings.</li>
      <li><strong>User Content &amp; Media:</strong> Product photos, videos, listing descriptions, shop details, and payment verification screenshots uploaded by you.</li>
      <li><strong>In-App Messages:</strong> Chat messages exchanged between buyers and sellers inside the app.</li>
      <li><strong>Device Identifiers:</strong> Push notification tokens (Firebase Cloud Messaging) to deliver chat and listing status notifications.</li>
    </ul>

    <h2>2. How We Use Your Information</h2>
    <ul>
      <li>To create and manage your user account, listings, and shops.</li>
      <li>To display nearby marketplace ads and enable buyer–seller communication.</li>
      <li>To verify ad/shop payments and prevent fraud or spam.</li>
      <li>To send important notifications about your posts, messages, and shop status.</li>
    </ul>

    <h2>3. Data Security &amp; Sharing</h2>
    <p>All data is transmitted securely over HTTPS/TLS encryption. We do <strong>not</strong> sell your personal data to third-party advertisers. Infrastructure providers (such as Firebase Authentication/Messaging and Cloudinary media storage) process data strictly to operate app features.</p>

    <h2>4. Data Retention &amp; Account Deletion</h2>
    <p>You can permanently delete your account and associated personal data at any time directly inside the app (<strong>Profile → Delete Account</strong>) or by following the instructions on our <a href="/delete-account">Account &amp; Data Deletion page</a>.</p>

    <h2>5. Contact Us</h2>
    <p>If you have questions about this Privacy Policy, contact Lakki Market Support at <a href="mailto:support@lakkimarket.com">support@lakkimarket.com</a>.</p>
  </div>
</body>
</html>`;
}

export function renderDeleteAccountHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Delete Account &amp; Data - Lakki Market</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.65; color: #1f2937; background: #f8f9f6; margin: 0; padding: 24px 16px; }
    .card { max-width: 780px; margin: 0 auto; background: #ffffff; border-radius: 14px; padding: 28px 24px; box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
    h1 { color: #176B45; margin-top: 0; font-size: 26px; }
    h2 { color: #176B45; font-size: 18px; margin-top: 24px; }
    ol, ul { padding-left: 20px; }
    .box { background: #ecefe9; border-left: 4px solid #176B45; padding: 12px 16px; border-radius: 8px; margin: 16px 0; }
    a { color: #176B45; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Lakki Market — Account &amp; Data Deletion</h1>
    <p>You can delete your Lakki Market account and personal data at any time using either of the methods below.</p>

    <h2>Option 1: Delete Directly in the App (Instant)</h2>
    <ol>
      <li>Open the <strong>Lakki Market</strong> app and sign in to your account.</li>
      <li>Go to the <strong>Profile</strong> tab.</li>
      <li>Scroll down and tap <strong>Delete Account</strong>, then confirm deletion.</li>
    </ol>

    <h2>Option 2: Request Deletion via Email</h2>
    <div class="box">
      Send an email to <a href="mailto:support@lakkimarket.com?subject=Delete%20My%20Lakki%20Market%20Account">support@lakkimarket.com</a> from your registered email address with the subject <strong>"Delete My Lakki Market Account"</strong>. Your account and personal data will be deleted within 7 business days.
    </div>

    <h2>What Data Is Deleted</h2>
    <ul>
      <li>Your user profile (name, email, phone number) and authentication record.</li>
      <li>Your active/pending marketplace listings, shop profile, and saved favorites.</li>
      <li>Your push notification device tokens.</li>
    </ul>
    <p>Certain payment transaction records may be retained only where required by applicable law or fraud-prevention rules.</p>
  </div>
</body>
</html>`;
}

# Security, Hosting & Backup Checklist

## Enforced Automatically in App Backend & Config
- **Managed Authentication**: Google Sign-In via Firebase Authentication (no custom password storage).
- **Hashed Shop PIN & Rate Limit**: The local 4-digit shop lock PIN is stored as a salted SHA-256 hash (`crypto.subtle.digest`) with automatic migration from legacy plain text and a 30-second cooldown after 5 consecutive failed attempts.
- **Strict Firestore Rules**: Default-deny database rules enforce verified-user sign-in, admin-only privileges, immutable ownership/timestamps, atomic one-time invite redemption, and strict field allowlists.
- **Input Validation & Sanitization**: Emails, worker permission flags, transaction line items, and totals are validated and stripped of unexpected fields before writing to Firestore.
- **Safe Error Handling & Stripped Logs**: Firestore and toast error paths return generic, user-friendly messages instead of leaking raw emails, UIDs, stack traces, or database internals to logs.
- **Edge & Browser Protections**: `vercel.json` sets `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Strict-Transport-Security`, and `Permissions-Policy`.
- **Upload Validation**: Photo and signature uploads restrict MIME types (`image/jpeg`, `image/png`, `image/webp`) and enforce a 5 MB max file size.
- **Dependency Audit**: Verified with `bun audit` (0 known vulnerabilities).

## Dashboard-Only Production Settings (Enable Manually)
1. **Vercel Hosting**
   - Enable **Deployment Protection** for preview/staging URLs.
   - Enable **Vercel Firewall / WAF** and DDoS mitigation.
   - Keep any server-side secrets in Vercel Environment Variables without `VITE_` / `NEXT_PUBLIC_` prefixes.
2. **Firebase & Google Cloud**
   - Enable **Firestore Automated Daily Backups / Point-in-Time Recovery (PITR)** in Google Cloud Console.
   - Set **budget alerts & spending caps** in Google Cloud Billing / AI Studio.
3. **Supabase (If Active)**
   - Ensure **Row-Level Security (RLS)** is enabled on every inventory/customer table so only authorized users can read or modify records.
4. **Domain Email & Monitoring**
   - Configure **SPF, DKIM, and DMARC** DNS records on any custom email domain.
   - Connect an uptime/error monitor (such as Sentry or Vercel Alerts) for failure spikes.
   - Publish a **Privacy Policy** and data-deletion contact before public distribution.

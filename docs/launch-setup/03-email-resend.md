# 03 — Sign-in emails (Resend)

**Why it's needed:** people sign in with their email and a 6-digit code. Resend sends those codes.
Without it, the Cloud refuses to start in production. Locally, codes are only written to a log file.

| | |
|---|---|
| Service | Resend (resend.com), free plan: 3,000 emails/month, 100/day |
| Account | Created 2026-10-16 by the owner (the "m.noman2112" Resend account) |
| Domain added | **getvibeport.com**, region **North Virginia (us-east-1)** |
| Resend domain id | 9399ee65-1f06-490a-af2b-08880bf446c0 |
| DNS records | DKIM TXT, `send` + `rsend` CNAMEs, DMARC TXT (see 02-dns.md). Added in Hostinger 2026-10-16 |
| Verification | ✅ **Verified** on 2026-10-16 (a few minutes after the records were added) |
| Sender address to use | `Vibeport <login@getvibeport.com>` (server setting `MAIL_FROM`) |
| Click tracking | On (Resend default). Sign-in emails don't need it; can be switched off in the domain's settings |
| Open tracking | Off |
| Receiving email | Not set up (no MX record) |

## The API key

- One key exists, **"sending access" only**. It can send email but can't change the account, which is
  the right kind for the server.
- **The key is not written here.** It lives in two places only:
  1. the password manager (save it there);
  2. the server file `/etc/themebot-cloud/cloud.env` as `RESEND_API_KEY=…` (put there on 2026-10-16,
     with `MAIL_FROM="Vibeport <login@getvibeport.com>"`).
- On 2026-10-16 the key was pasted into a Claude chat to speed up setup. To be safe, **create a fresh
  sending-only key before launch** (Resend → API keys → Create, permission "Sending access", domain
  getvibeport.com), use that one on the server, and delete the old one.

## How to test (after deploy)

Sign in on the web app with your own email: the code should arrive from `login@getvibeport.com` within a
minute. Resend → Logs shows every email sent and whether it was delivered.

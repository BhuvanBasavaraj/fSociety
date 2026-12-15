# Local board

Run with Node.js 24 and `npm run dev -- --hostname 127.0.0.1`. Use the same host consistently. Browser cookies for localhost and 127.0.0.1 are separate.

Accounts, sessions, threads, comments and votes live in `.data/board.sqlite`. Keep this folder private and back it up with the server stopped. Set `FSOCIETY_DATA` to an absolute directory to store the file elsewhere. A deployment needs persistent storage on a single host. An ephemeral serverless filesystem can lose data.

Browsing and guest posting are public. Usernames are lowercase, unique and 3–24 characters. No contact information is collected for login, so there is no email or phone reset. The server stores salted scrypt hashes and checks a 30-day session cookie. Signed-in posts appear on public profiles. Guest posts cannot be claimed later. Threads have no expiry.

## Existing Supabase data

With the existing public URL and anonymous key in `.env.local`, run `node --env-file=.env.local scripts/import-discussions.mjs` when Supabase is reachable. This copies publicly readable threads and replies into the local database. It skips existing IDs and preserves older author labels without connecting them to new accounts. It does not modify the remote database or sync later edits. Attachments still use the original Supabase bucket.

## Local verification

Run `node scripts/check-board.mjs` from the project directory with the development server on 127.0.0.1 port 3000 and the same data directory. The test creates a temporary account and public posts and removes its own records afterward. Use only on a local development instance.

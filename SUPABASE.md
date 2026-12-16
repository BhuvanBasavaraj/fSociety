# fSociety storage

1. Run [board.sql](supabase/board.sql), [societies.sql](supabase/societies.sql), [warden-applications.sql](supabase/warden-applications.sql), [warden-admin.sql](supabase/warden-admin.sql), [society-memberships.sql](supabase/society-memberships.sql), [thread-media.sql](supabase/thread-media.sql), [comment-replies.sql](supabase/comment-replies.sql), [comment-votes.sql](supabase/comment-votes.sql), [comment-ownership.sql](supabase/comment-ownership.sql), and [thread-ownership.sql](supabase/thread-ownership.sql) in order in the Supabase SQL Editor.
2. In the project root, set NEXT_PUBLIC_SUPABASE_URL to the HTTPS project URL and SUPABASE_SERVICE_ROLE_KEY to the server secret or service role key in .env.local. Keep this key out of client code, commits and chat. The board no longer uses the public anonymous key.
3. Restart Next.js after changing credentials. Use /login for sign-in and /login?mode=register to create a username. The home page remains open to guests.

The server stores salted scrypt hashes (N=131072, r=8, p=1, 64 bytes) in fs_users and SHA-256 digests of random 30-day session tokens in fs_sessions. The browser holds the session token in an HttpOnly cookie. Use HTTPS in deployment. The service key stays on the server. There is no password reset or contact information. Usernames are lowercase, and profiles, posts, replies and attachment URLs are public.

The application uses fs_threads and fs_replies for permanent discussions and vote totals. Guest posts have no username. Legacy display names never grant ownership. SQLite is no longer read or written. A database outage prevents sign-in and posting.

### Reviewing Warden applications

Grant a registered account access to `/admin` by inserting its exact lowercase username into `public.fs_admins` in the SQL Editor. Administrators can review the saved prompts, answers and assessments, then approve or reject each application. Approval grants the role in that society on the same transaction. Applicants see their review status.

Run `node scripts/train-warden.mjs` to retrain the five text classifiers from zero on the labeled examples in the repository. Scores measure similarity to this small synthetic corpus. Real applicant answers and languages outside the English training set have not been validated. The evaluator leaves a criterion unscored when there is little overlap with known terms.

Run `node --test scripts/check-auth.mjs` on Node 24 for simulated account and pagination checks. These checks never use project credentials. Before public launch, verify the live database connection, use a shared rate limiter across instances and review the public attachment bucket and its upload limits.

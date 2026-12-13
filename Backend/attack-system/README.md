# Attack & Recovery System

These scripts fulfil Section 3 of the assignment: a small attacking system that
tests YOUR OWN running server (or, during the assigned lab session, the group
you've been paired against), using only dummy data.

**Rules (from the assignment, follow strictly):**
- Only attack the system you are authorized to attack, only during the given time window.
- Run everything on your own machine / VM / isolated lab network — never a real server.
- Dummy data only.
- No scripts here crash or flood the network; they each send a handful of requests. The brute-force probe can lock the selected account, so use a disposable lab user only.

## Setup
```
npm install (the backend package already includes axios)
```
Make sure your server is running first: `node app.js` (from the project root).

## Scripts

1. **sqlInjectionTest.js** — tries classic SQLi payloads against `/api/auth/login`.
   Should all fail (401), because the project uses bind variables everywhere.
   ```
   node sqlInjectionTest.js
   ```

2. **bruteForceTest.js** — repeatedly logs in with wrong passwords against one
   account to confirm the lockout (HTTP 423) kicks in after 5 attempts.
   ```
   TARGET_EMAIL=user1@pharmacychain.com node bruteForceTest.js
   ```

3. **xssTest.js** — submits a `<script>` payload as a customer name and checks
   whether it comes back unescaped. Needs a valid JWT (log in first via Postman
   or curl, then paste the token).
   ```
   TEST_TOKEN=eyJhbGciOi... node xssTest.js
   ```

4. **crossBranchTest.js** — uses a Branch Admin/User token from one branch and
   confirms the `/api/stock` response never contains another branch's branch_id.
   ```
   TOKEN_BRANCH_A=eyJhbGciOi... node crossBranchTest.js
   ```

## Writing your two reports
- **As attacker:** record what each script tried and what the server returned.
- **As defender:** after running these against your own system, check
  `/api/audit-logs` (Super Admin only) — every login attempt (success or
  failure) is logged with timestamp, user, branch and IP, which is exactly
  what you point to in your defense report as "how we detected the attack."

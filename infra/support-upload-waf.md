# Control support-upload firewall configuration

The production Control CloudFront firewall blocked support replies under
`SizeRestrictions_BODY` (8 KiB) and `CrossSiteScripting_BODY` (multipart image
bytes or reply content). These are edge rules, separate from application limits.

`support-upload-waf.json` records the approved scoped configuration. It is a
merge fragment, not a complete web ACL or an automatic deployment script:

- Override only these two managed rules to Count so their labels remain available.
- Evaluate both corresponding label-based Block rules after the common managed
  group. They retain blocking for every request except POST multipart/form-data
  at `/api/control/saas/support/tickets/<numeric-id>/messages`.
- Preserve all other managed rules, ACL settings and protections. Never add a
  blanket Allow rule or exclude the entire managed group.
- This exception removes these two body checks for both text and file bytes on
  that route. Backend authentication, authorization, file signatures and upload
  limits remain enforced: 5 MiB/file, 10 MiB combined, 5 files per reply.

Before applying, read the current ACL, merge by rule name, preserve unrelated
rules, check capacity, and update with a fresh LockToken. Keep a rollback snapshot.
Validate using unauthenticated requests to nonexistent ticket 0: scoped uploads
reach API authentication (401); other oversized or XSS-like bodies remain blocked
(403). These probes cannot verify an authenticated reply save.

Canada QA currently has no WAF associated with its distribution. Do not attach a
new firewall to QA merely to apply this fragment. Its existing Nginx body limit is
25 MiB. Build Control with `--base=/control/` and same-origin `/api/control`; its
support URL is `/control/movira-control/support` and login is `/control/login`.

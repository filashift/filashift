# Business inquiry intake: Ops release conditions

The public service is opt-in. The static release does not install the Python API. Do not publish the form until the following are complete:

1. Confirm the PM's retention decision. Align the privacy notice and private cleanup schedule with it before enabling intake. The existing support cleanup job does not handle this directory. Do not apply it implicitly.
2. Confirm authorized private handling with the PM. Use the existing API service, no new external provider. Only set FILASHIFT_BUSINESS_DIR to a separate, private, non-web directory such as /var/lib/filashift/business after provisioning it for that service (0700, service account and restricted Ops access only). Without configuration, storage or write access the API cannot issue successful new receipts. No new Caddy route is needed.
3. Run python3 scripts/test-business-inquiry.py and node scripts/check-business-ui.mjs after building. These use isolated temporary storage and fictional records. Confirm a synthetic inquiry can be received, located by reference and removed under controlled conditions before opening public intake. Do not expose customer details in test evidence, routine summaries, logs, Git or the project board.
4. Confirm a monitored daily business count separate from support triage. The private queue holds one JSON record per request with a BIZ reference, UTC timestamp, status and inquiry fields. Keep the record name and inquiry fields stable for retry matching. Only authorized staff should review details. No automatic replies, marketing, billing or outgoing mail. Manual follow-up and invoicing are outside the app. The support email is a fallback, not an automatic destination.
5. Coordinate API and static rollout with normal Ops regression and release controls. For rollback, withdraw the static form and disable new submissions without deleting accepted inquiries. A timeout may mean storage succeeded; an unchanged retry in the same open form uses the same ID.

This queue is not a file-transfer channel. The customer must never be asked to enter student details, payment information or confidential project data here.

# DigitalEstate in India

Review date 23 December 2026 · Private teaching demo · No billing

**Keep the current version private and use invented records.** This is a code and official-source review. It is not legal certification. There was no review of corporate records, a hosted database, live cloud settings, processor contracts, penetration tests or actual incident procedures. A class project may still process real personal information through emails, IP logs and invitations. Do not assume an exemption.

## Run a private presentation

1. Run locally on loopback. Use a separate test database, invented files, adult participants and controlled test mailboxes. Avoid real family contacts, government IDs and bank or health information. Confirm institutional approval before involving participants.
2. If sharing a preview, require access control at the host for the entire site and API. Robots metadata discourages indexing but cannot prevent visits. Check that an unauthorised visitor cannot reach the preview. Disable public signups at the identity provider outside the app flow.
3. Give participants a private way to reach the organiser. The optional server settings below are **published** on /contact. Use an authorised project address, never private residential details. Leave them unset for a supervised offline presentation.
4. For any complaint, record receipt, acknowledge it privately, verify control of the test mailbox without asking for credentials, stop further processing on withdrawal where appropriate, handle account and related files, record the outcome and notify the participant. Assign a named person to check requests.
5. After assessment, end sessions and remove disposable accounts, test files, messages and mail from all environments according to the agreed cleanup schedule. Check backups, logs and any legal preservation duties before deletion. Closing a tab does not delete the data.

Optional public contact configuration in the server environment

```dotenv
DEMO_OPERATOR_NAME=
DEMO_OPERATOR_ADDRESS=
DEMO_GRIEVANCE_OFFICER=
DEMO_CONTACT_EMAIL=
```

## Code review and limits

| Area | Current behaviour | Before public use |
| --- | --- | --- |
| New registrations | The form and registration API require self-declared adulthood and separate terms and processing choices. The API checks the notice version. | Test every signup channel including external provider endpoints. Existing users and test fixtures have no retroactive attestation. Assess age assurance proportionate to risk. |
| Evidence | The existing registration audit attempts to record version and flags with a timestamp. Audit writes are best effort. | Preserve immutable copies of each notice, handle failed writes reliably, and link withdrawals and re-consent to each version. Update src/lib/demo-notice.ts with material changes. |
| User control | /terms, /privacy and /contact describe demo limits and manual requests. Optional site analytics is disconnected. | Add authenticated, trackable rights requests, revocation, escalation and tested deletion across every provider. Verify the actual host, browser storage and email processor inventory. |
| Files and sharing | Warnings ask for fictional files. The server processes authorised plaintext. A recipient may keep a downloaded copy. | The app cannot identify all real documents or data about children. Restrict data types and permitted recipients. Review invitation notices, wrongful release, appeals, revocation and third-party data before accepting sensitive content. |
| Pricing | No payment collection. All notices describe a free teaching demo. | Replace demo-only statements everywhere and re-review at the actual launch date. Do not reuse these notices as commercial terms. |

## Indian launch review

These are separate checks for the actual operator, data, customers and business model. Have an Indian technology/privacy lawyer assess scope, exemptions and updated notifications. Record the responsible owner and evidence for each item.

### Age, estate records and privacy

- Check capacity to contract under [Majority Act section 3](https://www.indiacode.nic.in/bitstream/123456789/15299/1/majorityact.pdf#page=2) and [Contract Act section 11](https://www.indiacode.nic.in/bitstream/123456789/2187/2/A187209.pdf#page=13). The 18+ restriction is a product rule. A declaration does not verify age, capacity, identity or authority over another person's records.
- Retain the distinction between a copy and a legally operative instrument. The [IT Act, First Schedule](https://www.indiacode.nic.in/bitstream/123456789/13116/1/it_act_2000_updated.pdf#page=36) excludes wills. Do not advertise probate, legal transfer or death verification. Review disputes, court orders and succession rules separately. A file recipient is not automatically a statutory data-rights nominee.
- Assess applicable IT Act section 43A and SPDI Rules 2011 duties during the transition, especially for passwords, financial and medical details. Document collection, consent, security review, retention, transfers and complaint handling. See the [government clarification](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=74990). Check potential intermediary status and obligations for hosted uploads under the [IT Rules and amendments](https://www.meity.gov.in/documents/gazettes-notifications/information-technology-intermediary-guidelines-and-digital-media-ethics-code-rules-2021-it-rules-2021-IjM5QjMtQWa).
- The [commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf#page=2) phases in the DPDP Act. Most processing, rights and child-related provisions are scheduled for May 2027. Confirm dates, corrections and exemptions at launch using the [Act](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf) and [official Rules and corrigendum](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025%3B).
- Map each purpose and legal basis for owners, invitees, verifiers, people named in files and evidence providers. Prepare itemised notices, language options, independent consent choices, withdrawal as easy as consent, access, correction, erasure, nomination and grievance procedures. Assess children’s data in uploads and invitations independently of the uploader’s age. Where required, implement verifiable parental or guardian consent and applicable restrictions before processing. Do not collect identity documents by default.
- Document processor contracts, locations, cross-border restrictions, deletion schedules, backup restoration and retention exceptions. Exercise the rights workflow end to end, including copies held by vendors. Review accessibility with keyboard and assistive technology users.

### Security operations

- Verify monitoring, restricted support access, restore drills, independent security assessment and a written incident plan. For covered entities, the [CERT-In Directions](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf) include reporting specified incidents within six hours of notice, a contact point, clock synchronisation and 180 days of ICT logs maintained within India. Confirm scope and exceptions against the [FAQs](https://www.cert-in.org.in/PDF/FAQs_on_CyberSecurityDirections_May2022.pdf). Application audit entries alone do not establish this.
- Separately prepare personal-data breach notices under [DPDP Rules 6 and 7](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf#page=26) for when applicable. Plan for prompt notices to affected people and the Board, with detailed Board follow-up within 72 hours unless extended. Keep those deadlines separate from CERT-In.

### Before accepting a payment

- Confirm business structure, applicable registrations, legal name, business address, customer support, complaint officer and contact channels. Check the [Consumer Protection (E-Commerce) Rules 2020](https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf#page=8) and [2021 amendment](https://consumeraffairs.gov.in/public/upload/files/Consumer%20Protection%20%28E-Commerce%29%20%28Amendment%29%20Rules%2C%202021_1732704241.pdf#page=2). For covered entities plan for 48-hour complaint acknowledgement and redress within one month. Assess resident nodal officer requirements for the entity type.
- Publish actual INR totals, taxes, billing period, trials, auto-renewals, cancellation and refund terms, downtime, expiry and post-cancellation retrieval. Decide how a missed payment affects recipients and pending releases. Require an affirmative purchase and test cancellation, refund and failed payments. Review [dark pattern guidelines](https://consumeraffairs.gov.in/public/upload/files/The%20Guidelines%20for%20Prevention%20and%20Regulation%20of%20Dark%20Patterns%2C%202023_1732705993.pdf#page=7).
- Select an appropriate payment provider and verify recurring mandate setup, notices and revocation with it under the [RBI framework](https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=13374&Mode=0&fn=9). Keep card credentials outside the vault. Have a chartered accountant determine GST registration, supply classification, invoices and records for your situation. Start with the [CGST Act](https://cbic-gst.gov.in/pdf/CGST-Act-2017-amended-01012022.pdf) and verify later amendments.
- Check project name, university IP policy, asset provenance, font and dependency licences. Keep evidence of permissions and review advertising claims against actual security and service performance.

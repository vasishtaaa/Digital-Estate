# Staging permission checks

Use a disposable staging project after migrations 001–006. Set URL, ANON_KEY and JWT for an ordinary test user. Supply valid fixture JSON files named after each table, using another test estate and the current user as owner. Never point at production.

```sh
for table in trusted_verifiers beneficiaries assets; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "$URL/rest/v1/$table" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" --data-binary "@$table.json")
  case "$code" in 401|403) echo "$table denied";; *) echo "$table unexpected $code"; exit 1;; esac
done
```

Check each table for historical mismatches before validating constraints. Investigate and repair affected rows with estate owners. Do not delete records automatically.

```sql
SELECT r.id FROM public.assets r LEFT JOIN public.estates e ON e.id=r.estate_id AND e.owner_id=r.owner_id WHERE e.id IS NULL;
ALTER TABLE public.assets VALIDATE CONSTRAINT assets_estate_owner_fk;
SELECT r.id FROM public.beneficiaries r LEFT JOIN public.estates e ON e.id=r.estate_id AND e.owner_id=r.owner_id WHERE e.id IS NULL;
ALTER TABLE public.beneficiaries VALIDATE CONSTRAINT beneficiaries_estate_owner_fk;
SELECT r.id FROM public.trusted_verifiers r LEFT JOIN public.estates e ON e.id=r.estate_id AND e.owner_id=r.owner_id WHERE e.id IS NULL;
ALTER TABLE public.trusted_verifiers VALIDATE CONSTRAINT trusted_verifiers_estate_owner_fk;
```

## Profile update denial

Use an active disposable staging account. Set ME to its UUID and JWT to its normal authenticated access token. Verify the profile is readable before testing the write so an expired JWT cannot pass the test.

```sh
set -eu
profile="$URL/rest/v1/profiles?id=eq.$ME"
curl -fsS "$profile&select=id" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" | jq -e --arg id "$ME" 'length == 1 and .[0].id == $id'
code=$(curl -sS -o /dev/null -w '%{http_code}' "$profile" -X PATCH -H "apikey: $ANON_KEY" -H "Authorization: Bearer $JWT" -H "Content-Type: application/json" --data '{"account_status":"active"}')
test "$code" = 403
```

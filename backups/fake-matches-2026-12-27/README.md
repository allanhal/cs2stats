# Fake matches from the ARTEX security test (2026-12-27)

`fake-matches.csv` holds the 108 fake rows that an ARTEX security test, run by
the site owner, wrote to the `matches` table through the then-unauthenticated
upload API. All players and matches are synthetic. The rows were removed from
the live databases on 2026-12-31. The holes were fixed in commit `b53160e`.

**These rows contain attack payloads and made most pages return a 500 error.
Only reimport them into a test database.**

`record` is gzipped JSON, stored as hex (`\x...`).

To reimport, in `psql` from this folder:

```sql
\copy matches from 'fake-matches.csv' with (format csv, header)
update app_config set revision = revision + 1 where id = 1;
```

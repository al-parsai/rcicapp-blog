# rcicapp-blog

Published articles for the RCIC App blog at [rcicapp.ca/blog](https://rcicapp.ca/blog). The site reads this repository's `main` branch, so a change here is live within about fifteen minutes.

**This repository is public.** Finished articles only: no drafts, client facts, firm names or internal notes.

```
index.json                        every article's details, in both languages
articles/<slug>/en.md, fr.md      the text
articles/<slug>/images/<name>     PNG, JPEG or WebP, up to 1 MB each
```

An article is public on the site from its `publishAt` (UTC). To take one down, remove its entry from `index.json`.

Before every push: `node scripts/check.mjs`

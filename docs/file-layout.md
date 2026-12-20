# File layout

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── workflows/
├── assets/
│   ├── brand/
│   └── icons/
├── config/
├── docs/
│   ├── operations/
│   └── quality/
├── locales/
├── scripts/
└── tests/
    └── fixtures/
```

The root application files remain at the top level for direct GitHub Pages hosting. Supporting assets, configuration, documentation, automation, and tests are grouped into their own directories. Git tracks directories through their files; empty directories are not stored.

# Arabic font: Thmanyah Sans

The signed-in panel uses **Thmanyah Sans** (خط ثمانية) when the language is Arabic. English, the admin and the public site are unchanged.

## Installing the files

The font files are not in this repository. Their licence allows use in websites and apps, but not sharing or hosting the files themselves. Get them from <https://font.thmanyah.com> and place these three, unmodified, in `client/public/fonts/thmanyah/` before building:

```
thmanyahsans-Regular.otf   weight 400
thmanyahsans-Medium.otf    weight 500
thmanyahsans-Bold.otf      weights 600 and up
```

`npm run build` copies them to `client/dist/fonts/thmanyah/`. A server that builds from Git needs the same three files added to that folder. If they are missing, the panel falls back to Noto Sans Arabic and keeps working.

## Licence points to keep in mind

- Commercial use in websites and applications is allowed, as part of a packaged product.
- Redistributing, hosting for download, or modifying the files is not. That is why they are ignored by Git and used as the original OTF instead of being converted to WOFF2.
- Any web font can be fetched by a visitor's browser. Ask <ask@thmanyah.com> to confirm your public deployment, and whether they provide WOFF2 files.

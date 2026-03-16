# Nookmark

Nookmark fetches bookmark metadata in [apps/web/convex/fetchMetadata.ts](/Users/abdul/Documents/nookmark/apps/web/convex/fetchMetadata.ts).

Image preview behavior:

- Use `og:image` when the page provides one.
- Fall back to a ScreenshotOne screenshot when no OG image is available.

## Screenshot Setup

Set these environment variables for the Convex runtime:

```bash
SCREENSHOTONE_ACCESS_KEY=your_access_key_here
```

Optional:

```bash
SCREENSHOTONE_BASE_URL=https://api.screenshotone.com/take
```

Without `SCREENSHOTONE_ACCESS_KEY`, bookmarks still save normally and just skip the screenshot fallback.

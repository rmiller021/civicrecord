# CivicRecord

Independent, searchable guides to Indiana public meetings. The viewer embeds the original YouTube recordings with topic links, captions and summaries. Verify details against the recordings; summaries and captions may contain errors.

## Local preview

Serve the checked-in static site with `python3 -m http.server 8765 --bind 127.0.0.1 --directory docs` and open `http://127.0.0.1:8765/`. No build is required to preview. Direct file URLs lack the HTTP referrer needed by YouTube.

## Update workflow

Use `agent.json` for source data rules and `videos.json` for examples. Add timed caption JSON to `transcripts/`. The shared templates are `home.html`, `viewer.html`, their stylesheets and `viewer.js`. The root index is a local redirect, not the viewer.

To regenerate, use Python 3.11+ with Pillow and the DejaVu Sans Bold and Serif fonts installed. Run `python build.py && python check.py` from the project root. The build replaces `docs/` completely. Review `git status` and `git diff --stat`, then commit source changes and generated output together. Keep meeting and topic paths stable so prior shares continue working. Check player seeks and sharing in a browser before publishing.

Only `docs/` is intended for static hosting. Version control does not enable hosting or configure DNS.

# contrib-watch

A static page that follows one person's public contributions to other projects:
pull requests, issues and bug reports on GitHub, Redmine and Bugzilla, and where
each one stands.

Public records only. A state is shown as the tracker reports it; nothing is inferred.

## Layout

- `collector/`: Python (standard library only). Asks each tracker for the owner's
  public records and writes `data/contributions.json`.
- `site/`: the static page (plain HTML, CSS and JavaScript) that reads that file.
- `tests/`: the collector's tests, with every network call replaced.
- `.github/workflows/`: collect on a schedule; deploy the page to GitHub Pages.

The design follows craft-watch (github.com/overprivileged/craft-watch, MIT).

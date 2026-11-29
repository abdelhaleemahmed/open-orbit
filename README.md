# Open Orbit

One person's open-source work in one orbit. A static page that follows their public
contributions to other projects:
pull requests and issues on GitHub, issues on a project's Redmine, bug reports on a
Bugzilla, and where each one stands - open, merged or closed, and who acts next.

And their own projects ("My projects", `?view=mine`): for each repository
listed in `collector/config.json` under `my_projects`, its commits, releases, and the issues
and pull requests other people opened there. Only listed repositories appear.

Public records only. A state is shown as the tracker reports it; nothing is guessed.

## Layout

- `collector/` - Python 3 (standard library only). One file per tracker (`github.py`,
  `redmine.py`, `bugzilla.py`, `manual.py`), the owner's own projects (`repos.py`),
  the record every item becomes (`model.py`),
  safe writing and history (`store.py`), and the run (`__main__.py`). Configured in
  `collector/config.json`.
- `data/` - `contributions.json` (written by the collector, not committed),
  `history/` (one small file per day, committed), `manual.json` (hand-written entries).
- `site/` - the page: plain HTML, CSS and JavaScript modules, no build step.
- `tests/` - `unittest` tests with the network replaced; `browser_smoke.py` for the page.
- `tools/serve.py` - local preview.
- `.github/workflows/` - collect every three hours, deploy to GitHub Pages, run the tests.

## Run it locally

```sh
GITHUB_TOKEN=$(gh auth token) python3 -m collector   # writes data/contributions.json
python3 tools/serve.py                               # http://127.0.0.1:4321/
python3 -m unittest discover -s tests -t .           # the tests
```

The token is read from the environment only and is never printed or stored.

## Publish it

Live at https://abdelhaleemahmed.github.io/open-orbit/ (repository: github.com/abdelhaleemahmed/open-orbit).

1. Push this folder as a repository on GitHub.
2. Settings > Pages > Source: GitHub Actions.
3. Settings > Variables > Actions: `PAGES_ENABLED` = `true`.
4. Actions > Update data > Run workflow (later runs follow the schedule).

## Licence

MIT, Copyright (c) 2026 Ahmed Abdelhaleem Ahmed: see `LICENSE`.

## Credits

The look and several ideas come from craft-watch
(github.com/overprivileged/craft-watch), Copyright (c) 2026 Overprivileged, MIT License;
its licence is in `LICENSES/craft-watch-MIT.txt`, and each file that copies from it says so.

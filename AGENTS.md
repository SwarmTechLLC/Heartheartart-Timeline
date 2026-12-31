# Project rules

Follow the [Python src layout](https://packaging.python.org/en/latest/discussions/src-layout-vs-flat-layout/).
Use src/heartheartart_timeline/ for all importable application code and
tests/ for tests. Match the distribution name heartheartart-timeline by
replacing hyphens with underscores in the Python package name.
Keep main.py, pyproject.toml and uv.lock at the repository root. Use the
installed package via uv run. Never modify sys.path to import source files.

Use one persistent Chrome context backed by data/browser-profile/ or the existing .profile/.
Give each service its own tab and its own integrations/<service>.py module.
Define interactive sites in their modules using the shared Site class and
register them in integrations/sites.py. Keep URLs and authentication in
the service module. Never give one service another service's credentials.

Keep main.py limited to importing and calling heartheartart_timeline.bootstrap.main.
Apply SOLID to every Python module.

- Single responsibility. Keep startup and configuration in bootstrap.py,
  browser lifetime in browser.py, workflow in app.py and service-specific
  URLs, selectors and authentication in integrations/.
- Open/closed. Use Session for automated login and Site for interactive
  sign-in. Keep service branches out of the workflow.
- Liskov substitution. Every session must implement the same contract.
  open_home returns whether sign-in is visible. Propagate browser failures.
- Interface segregation. Keep protocols limited to operations their callers use.
- Dependency inversion. Pass dependencies into workflows. Keep concrete
  browser and service imports outside app.py.

Keep credentials in environment variables. Never commit or delete browser
profiles during startup. Run `uv run python -m unittest discover -s tests`
before handing off changes. Use offline fixtures for sign-in tests.

## Naming

Keep the name Heartheartart Timeline and package heartheartart_timeline.
Use HHA_ for application settings, NEXT_PUBLIC_HHA_ for non-secret browser
settings, and hha. for browser preferences. Preserve SDK environment names.
Use artworks for catalog records, storage_key for object paths, _at for
timestamps, _id for identifiers and explicit units for sizes. Keep migrations
transactional and test upgrades with existing moderation decisions.

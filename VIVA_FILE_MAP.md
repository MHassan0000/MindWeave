# Viva file map

Open `index.html` directly in your browser. No installation or build is needed.

HTML defines structure, CSS defines appearance, and JavaScript defines behavior.

## CSS: where to make visual changes

- `css/01-base.css` ? Global colors, dark theme, resets, and shared styles.
- `css/02-sidebar.css` ? Sidebar, search, and sidebar note cards.
- `css/03-workspace.css` ? Toolbar, graph, cards, connections, and workspace controls.
- `css/04-list.css` ? List view cards and layout.
- `css/05-inspector.css` ? Note details, edit form, and related controls.
- `css/06-responsive.css` ? Screen-size rules for tablets and phones.

## JavaScript: where to make behavior changes

- `js/01-state.js` ? Shared settings, screen sizes, and the current workspace state.
- `js/02-theme.js` ? Load, apply, and toggle the light and dark themes.
- `js/03-storage.js` ? Save and load notes; create the initial demonstration workspace.
- `js/04-helpers.js` ? Colors, icons, filtering, tags, storage status, and small reusable helpers.
- `js/05-notes.js` ? Open the inspector and create, edit, save, or delete notes.
- `js/06-connections.js` ? Start, cancel, create, and remove connections between notes.
- `js/07-render.js` ? Draw the sidebar, graph, list, filters, and note inspector from state.
- `js/08-graph-controls.js` ? Reset filters, zoom and fit the graph, and drag note cards.
- `js/09-sidebar.js` ? Open and close the mobile sidebar and manage keyboard focus.
- `js/10-events.js` ? Connect clicks, typing, keyboard shortcuts, and resize events to functions.
- `js/11-startup.js` ? Load saved data and initialize the page when its HTML is ready.

## How the files work together

The numbered JavaScript files are ordinary classic scripts loaded with `defer`.
The browser downloads them while reading HTML, then executes them in their listed
order after the HTML is parsed. They share top-level variables and functions.
`state` is the current data; action functions change it; rendering functions update
the HTML; `persist()` saves changes in localStorage. Startup runs last.
Do not wrap individual files in separate functions: they need the shared scope.
Keep stylesheet order too: later responsive rules override earlier rules.

## Quick practice changes

- Change theme colors: `css/01-base.css` (CSS custom properties).
- Change graph card appearance: `css/03-workspace.css`.
- Change mobile layout: `css/06-responsive.css`.
- Change sample notes: `demonstrationWorkspace()` in `js/03-storage.js`.
  Existing saved notes take priority; use a fresh browser profile to see samples.
- Change note validation or saving: `saveNote()` in `js/05-notes.js`.
- Change search matching: `matches()` in `js/04-helpers.js`.
- Change zoom behavior: `zoomTo()` in `js/08-graph-controls.js`.
- Change shortcuts: `bindEvents()` in `js/10-events.js`.

The older VIVA guides refer to `style.css` and `script.js`. Those names now mean
the CSS and JavaScript folders respectively; use this map to find each function.

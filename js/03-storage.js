'use strict';

const storage = {
  load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) return { kind: 'missing' };
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.notes) || !Array.isArray(saved.connections)) {
        throw new Error('Invalid workspace');
      }
      const seen = new Set();
      const notes = saved.notes.map((note) => {
        if (!note || typeof note.id !== 'string' || seen.has(note.id) ||
            typeof note.title !== 'string' || !note.title.trim() ||
            typeof note.content !== 'string' || !Array.isArray(note.tags) ||
            !note.tags.every((tag) => typeof tag === 'string') ||
            !Number.isFinite(note.x) || !Number.isFinite(note.y)) {
          throw new Error('Invalid note');
        }
        seen.add(note.id);
        return { ...note, x: Math.max(20, note.x), y: Math.max(20, note.y) };
      });
      const pairs = new Set();
      const connections = saved.connections.filter((connection) => {
        if (!connection || !seen.has(connection.source) || !seen.has(connection.target) ||
            connection.source === connection.target) return false;
        const key = pairKey(connection.source, connection.target);
        if (pairs.has(key)) return false;
        pairs.add(key);
        return true;
      }).map(({ source, target }) => ({ source, target }));
      return { kind: 'saved', data: { notes, connections } };
    } catch (error) {
      return { kind: 'error' };
    }
  },
  save(workspace) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1, notes: workspace.notes, connections: workspace.connections,
      }));
      return true;
    } catch (error) {
      return false;
    }
  },
};

function demonstrationWorkspace() {
  const createdAt = new Date().toISOString();
  return {
    notes: [
      {
        id: 'fundamentals',
        title: 'JavaScript Fundamentals',
        content: 'The building blocks of JavaScript: variables, data types, operators, and functions.\n\nUse const by default and let when a value needs to change. Practice breaking a problem into small functions, each with one clear job.\n\nA strong foundation makes every new concept easier to connect.',
        tags: ['javascript', 'basics'],
        x: 398,
        y: 244,
        createdAt,
      },
      {
        id: 'dom',
        title: 'DOM Manipulation',
        content: 'The DOM represents a web page as a tree of objects. Select elements with querySelector, update their textContent, and use classList to change how they look.\n\nCreate elements with document.createElement and append them to the page. Keep user-provided content safe by rendering it as text.',
        tags: ['dom', 'javascript'],
        x: 86,
        y: 72,
        createdAt,
      },
      {
        id: 'events',
        title: 'Events',
        content: 'Events turn a static page into an interactive experience. Use addEventListener to respond to clicks, keyboard input, and form submissions.\n\nThe event object tells you what happened. Event delegation lets a parent handle events from many children, including elements created later.',
        tags: ['events', 'dom'],
        x: 708,
        y: 76,
        createdAt,
      },
      {
        id: 'async',
        title: 'Asynchronous JavaScript',
        content: 'Some tasks take time: requesting data, reading files, or waiting for a timer. Asynchronous code lets the rest of the page keep responding while those tasks finish.\n\nThe event loop coordinates when callbacks run. Use async and await to make promise-based code easier to read.',
        tags: ['async', 'javascript'],
        x: 726,
        y: 341,
        createdAt,
      },
      {
        id: 'promises',
        title: 'Promises',
        content: 'A promise represents a value that may become available later. It can be pending, fulfilled, or rejected.\n\nChain .then() for successful results and .catch() for errors, or use await inside an async function. Promise.all is useful when independent requests can run together.',
        tags: ['async', 'patterns'],
        x: 449,
        y: 545,
        createdAt,
      },
      {
        id: 'fetch',
        title: 'Fetch API',
        content: 'Use fetch() to request data from a server. It returns a promise containing a Response.\n\nCheck response.ok before reading response.json(). Handle network failures and HTTP errors so the interface can give useful feedback.\n\nTry fetching a small JSON file and displaying the results in the DOM.',
        tags: ['api', 'async'],
        x: 118,
        y: 532,
        createdAt,
      },
      {
        id: 'storage',
        title: 'Local Storage',
        content: 'localStorage keeps small amounts of data in the browser across refreshes. Values are strings, so use JSON.stringify to save objects and JSON.parse to restore them.\n\nKeep storage access in a separate function and wrap it in try/catch. Storage may be unavailable or full. Never store passwords or sensitive information here.',
        tags: ['browser', 'storage'],
        x: 70,
        y: 298,
        createdAt,
      },
    ],
    connections: [
      { source: 'fundamentals', target: 'dom' },
      { source: 'fundamentals', target: 'events' },
      { source: 'fundamentals', target: 'async' },
      { source: 'fundamentals', target: 'storage' },
      { source: 'dom', target: 'events' },
      { source: 'dom', target: 'storage' },
      { source: 'async', target: 'promises' },
      { source: 'promises', target: 'fetch' },
      { source: 'fetch', target: 'storage' },
    ],
  };
}


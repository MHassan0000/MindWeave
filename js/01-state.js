'use strict';

const STORAGE_KEY = 'mindweave.workspace.v1';
const THEME_KEY = 'mindweave.theme.v1';
const NODE_WIDTH = 224;
const NODE_HEIGHT = 158;
const BASE_WIDTH = 1040;
const BASE_HEIGHT = 740;
const GRAPH_TOP_INSET = 36;
const GRAPH_BOTTOM_INSET = 56;
const $ = (id) => document.getElementById(id);
const mobileQuery = window.matchMedia('(max-width: 700px)');
const sidebarQuery = window.matchMedia('(max-width: 1000px)');
const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

const state = {
  notes: [],
  connections: [],
  selectedId: null,
  editingId: null,
  formMode: null,
  formOriginal: '',
  query: '',
  tag: '',
  view: mobileQuery.matches ? 'list' : 'graph',
  connectingFromId: null,
  zoom: 1,
  worldWidth: BASE_WIDTH,
  worldHeight: BASE_HEIGHT,
  autoFit: true,
  sidebarOpen: false,
  saved: true,
  drag: null,
  returnFocus: null,
};


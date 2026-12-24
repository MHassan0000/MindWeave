---
name: MindWeave
description: A workspace for connected course notes in light and dark themes.
colors:
  canvas: "#0c110e"
  rail: "#121915"
  paper: "#171e1a"
  ink: "#eff4ed"
  muted: "#a6b3ac"
  line: "#344139"
  primary: "#c9f277"
  inverse: "#142016"
  hero-citron: "#c9f277"
  soft: "#27342b"
  danger: "#ffa69c"
typography:
  display:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "clamp(58px, 6.5vw, 102px)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.065em"
  hero-emphasis:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "1.03em"
    fontWeight: 500
    lineHeight: 0.95
    letterSpacing: "-0.055em"
  note-title:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.23
  body:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "14px"
rounded:
  chip: "6px"
  input: "7px"
  button: "8px"
  graph-card: "9px"
  dialog: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.inverse}"
    rounded: "{rounded.button}"
    padding: "10px 15px"
  hero-action:
    backgroundColor: "{colors.hero-citron}"
    textColor: "#17251d"
    padding: "11px 19px"
    rounded: "{rounded.button}"
  nav-item:
    textColor: "{colors.muted}"
    padding: "8px"
  dialog-input:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.input}"
    padding: "10px 12px"
  tag-filter:
    rounded: "{rounded.chip}"
    padding: "4px 8px"
  preview-node:
    backgroundColor: "#f9fbf1"
    rounded: "{rounded.button}"
    padding: "10px 14px"
---

# MindWeave design system

## Identity

The folded M is built from a single angular silhouette and two shaded folds on a citron tile. Use the same master at favicon, sidebar and wordmark sizes. Its built-in contrast works on both pine and pale paper backgrounds.

## Color and type

The dark interface uses near-black pine, white ink and citron actions. The light interface uses pale paper, forest ink and darker green actions. Both use Poppins for controls and note titles. Newsreader gives the workspace name and the selected sample note the feel of a notebook heading.

## Homepage

The sample workspace leads alongside the headline. Its three subject buttons switch between actual examples. Selecting a card traces its connections and opens the note text underneath. At intermediate widths the headline moves above the board, and on phones the map and detail read vertically. Reduced-motion users see the current state without the entrance or line animation.

## Editor

A 264px sidebar holds the library, search, notes and tag filters. It collapses to a 68px rail on desktop and becomes a drawer at 900px. Notes use paper surfaces with topic-colored labels. Connection counts share the label row so students can scan a map before opening a card. The current view and selection have distinct fills, and keyboard focus uses a visible outline in both themes.

The library uses notebook covers with a narrow binding line. Each opens a workspace and shows its note count and most recent edit date.

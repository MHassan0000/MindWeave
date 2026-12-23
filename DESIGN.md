---
name: MindWeave
description: A workspace for connected course notes in light and dark themes.
colors:
  canvas: "#0c0c0d"
  rail: "#101012"
  paper: "#121214"
  ink: "#f3f1ee"
  muted: "#aba8a5"
  line: "#333235"
  primary: "#ffc39b"
  inverse: "#21160e"
  hero-peach: "#ffcaab"
  soft: "#292729"
  danger: "#ffa69c"
typography:
  display:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "clamp(66px, 6.8vw, 104px)"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.052em"
  hero-emphasis:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "1.08em"
    fontWeight: 500
    lineHeight: 0.95
    letterSpacing: "-0.047em"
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
  graph-card: "13px"
  dialog: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.inverse}"
    rounded: "{rounded.button}"
    padding: "10px 15px"
  hero-action:
    backgroundColor: "{colors.hero-peach}"
    textColor: "#1c1510"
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
    backgroundColor: "#1d1c1f"
    rounded: "{rounded.button}"
    padding: "10px 14px"
---

# MindWeave design system

## Overview

**Creative North Star — The woven knot**

Copper and silver threads loop through one another. Dark mode uses the original low-key lighting, and light mode uses a brighter cutout that lets the paper canvas show through the gaps. The landing page gives this image as much room as the headline. Inside a workspace, fine wires carry the same idea into a map that students can read and edit.

- Warm off-white type and peach actions on charcoal surfaces.
- A single italic serif line in the hero, with semibold sans-serif titles on note cards.
- Fine borders, dots and wires that keep the map legible around the notes.

## Colors

The canvas is the darkest plane. The rail sits one step lighter and the paper surface holds tools and text. Muted gray distinguishes metadata from titles. Peach marks the primary action, keyboard focus and active filters. The home hero uses a slightly lighter peach on its main button.

Graph cards use four subdued fills: graphite (#202124), brown (#2b2420), plum (#28232c) and slate (#20272b). Each has its own rim and pale foreground. A peach outline marks the selected card across all four fills. Salmon marks errors and destructive actions.

## Typography

Self-hosted Poppins sets the navigation, workspace headings, graph card titles, body and controls. In the hero, the first line is tightly tracked and the second line uses Newsreader italic. Supporting copy spans up to 405px at a line height of 1.57. Newsreader appears upright in the sample note detail and dialog headings.

## Layout

The home page aligns the header, hero and preview on a centered measure capped at 1280px. The hero divides almost evenly between copy and artwork. At 640px and below, the artwork moves below the actions, the map preview stacks above its note detail and the page has 20px side margins.

The workspace fills the viewport. Its 264px sidebar groups library navigation, search, a scrollable note index and tag filters. The brand and account controls stay in reach. On desktop, the sidebar can collapse to a 68px rail, giving the canvas more room. At 900px and below, navigation opens as a drawer. At 700px and below, the inspector fills the screen. The separate library page uses a centered 840px measure.

## Elevation & Depth

One-pixel borders separate workspace panels. The woven hero artwork carries its own highlights and shading. Preview nodes cast a small shadow (0 5px 16px #0003) on the dotted board. The primary hero action has a pale inset highlight. Dialogs sit over a dark translucent backdrop with 5px blur.

## Shapes

Controls have compact corners. Tags use the smallest radius, followed by fields and buttons. The larger 13px radius distinguishes graph cards from controls. The sample map window clips its contents to a 14px radius. Fine curved wires terminate at the graph cards' circular handles.

## Components

- **Actions.** The home hero pairs a filled peach action with a text action and directional arrow. In the workspace, filled buttons carry the primary action. They brighten on hover. Disabled controls drop to 62% opacity.
- **Navigation and filters.** Header links brighten on hover. The selected rail entry and pressed tag filter use a soft charcoal fill with peach text.
- **Fields and dialogs.** Labels sit above dark fields with a visible border and peach caret. The dialog groups its actions below the form. Keyboard focus uses a 3px peach outline offset by 3px.
- **Graph cards.** A type label and icon precede the serif title and two-line excerpt. A small footer carries the link count. Selecting a card draws a 2px peach outline and exposes its details.
- **Interactive preview.** Three selectable notes share a dotted board with copper-colored wires. The selected note has a brown fill and warm rim. Its detail panel contains a title, excerpt and buttons for related notes.
- Selecting a note traces its two connections outward. A mouse can gently tilt the hero artwork. Reduced-motion mode keeps both effects static and preserves the selected note's copper outline.

## Do's and Don'ts

### Do

- Do pair the selected map note with its title and details.
- Do keep the hero artwork proportionate when it moves below the copy.

### Don't

- Don't use the error color for selected notes.
- Don't apply the hero's italic styling to workspace controls.

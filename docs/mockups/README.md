# Mockups

This folder contains static mockups for reviewing Paralleax UX before production changes.

Mockups are standalone HTML/CSS where practical. They are not app source and should not add domain concepts beyond the MVP.

## Available Mockups

- [PAR-11 interaction inspector](par-11-interaction-inspector.html): one focused proposal with compact per-Trigger source rows, graph-style markers, accessible rule summaries, the existing Trigger-inspector editing flow, and synthetic cases.
- [Story Canvas mockups](story-canvas.html): compact canvas, Trigger marker routing, inspector, and author simulation references.
- [Story Canvas creative workspace reference](story-canvas-creative-workspace.png): bitmap visual direction for the authoring workspace, inspector, canvas, Trigger markers, and component styling.

## Usage

Open the HTML files in a browser. For the PAR-11 comparison scenarios and isolated local stack procedure, see [the PAR-11 audit](../audits/par-11-interaction-inspector-2026-12-02.md).

Use the mockups to review layout, density, visual identity, and interaction affordances before implementing corresponding behavior in React.

Bitmap references are visual direction only. Keep editable HTML/CSS mockups as the source for layout experiments that need to evolve in the repository.

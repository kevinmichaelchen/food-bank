---
name: visual-check
description: Iteratively check the /rescue, /orders and /replay screens and the /rescue printout, visually and by keyboard, on the real sample data at phone, laptop and wide sizes and in print preview. Use after any UI or CSS change, before recording a demo, or when comparing mockups.
---

# Visual check loop

The rubric's "Works" test is "Does it run from start to finish in the demo?" Layout bugs on a phone or in print break that. Look after every small change, not once at the end.

The method follows [Linear's redesign](https://linear.app/now/how-we-redesigned-the-linear-ui). They stress-tested "the environment, the appearance, and the hierarchy", from condensed to spacious, and "worked by type of view (list, board, split, etc.)". Here the view types are the list or queue, the detail or review panel, the draft dialog and the /rescue printout.

## Each iteration

1. Make one focused change, then run `pnpm bundle`. The browser scripts are built from `src/*-view.ts` and `src/review.ts`.
2. Start at `/` on the dev server already running with `sample/` data. Follow the workflow link, check that the brand returns home and verify the direct route still works. Use the sidebar too: the current page is marked; below 1100px the Menu opens, Escape closes it and focus returns to the button.
3. Look at each view type at a phone width, a laptop width and a wide width, and in print preview for /rescue `ready` offers.
4. Note what broke, fix one thing, and repeat.
5. Keep screenshots out of git.

## What to look at

- **Hierarchy:** the next action is obvious, the export source is visible, and you can see what went in, what came out and what a person still decides. That last point is the pack's "Show input and output" rule.
- **Truth:** on-screen numbers match the data, estimates show their basis, and illustrative elements are labelled.
- **Tables:** use the guidance in [`evidence-first/references/sources.md`](../evidence-first/references/sources.md): NN/g, Carbon and the zebra-striping research.
- **Targets:** at least 24×24 CSS px ([WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- **Keyboard:** every action is reachable, focus is visible, and Escape closes dialogs. See WCAG 2.1.4 for single-key shortcuts.
- **Colour:** status also has words. Print in black and white and it still reads.

## Done when

The demo path works at every width you checked and in print preview, and `pnpm check` passes. Report the widths and views you actually checked.

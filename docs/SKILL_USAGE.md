# UI UX Pro Max — usage and design decisions

Prepared 10 December 2026. This records actual use of the upstream skill for the plan and the resulting version3 implementation. The upstream checkout was read and used without modifying its source; it is not an installation claim for the user's Windows project.

## Source

Repository: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
Pinned checkout: `9ea32acb021f2a8cc1389cc941f9219c75d16e8e`
License at the inspected checkout: MIT.
Script used: `src/ui-ux-pro-max/scripts/search.py`.
The skill, quick reference, and applicable interaction guidance were read. The cloned skill was used without modifying its instructions or source.

The inspected application uses HTML, vanilla JavaScript, Canvas and Tailwind 3.4.19, with Node/Express and Appwrite. Stack recommendations were evaluated against that existing code.

## Commands executed and fit assessment

Paths below are relative to the pinned upstream checkout. The actual execution used its absolute local script path.

| Query / command arguments                                                                                        | Result and design decision                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"education physics learning editorial" --design-system --variance 2 --density 4 -p LearnSim --format markdown`  | Minimalism/Swiss-style spacing was relevant. A marketing feature showcase, preschool-oriented font pairing and the default indigo palette did not fit this product brief. The complete recommendation was not accepted.            |
| `"university scientific laboratory tool" --design-system --variance 2 --density 4 -p LearnSim --format markdown` | This was the single narrower retry. It still proposed a marketing single-column pattern, archive-like typography and dark orange palette. No suitable complete generated design-system match was established.                      |
| `"editorial readable scientific" --domain typography -n 3`                                                       | The News Editorial pairing supplied Newsreader as a restrained title-font candidate. The project plan uses that optionally, with Georgia fallback and system UI for form/body text. This adaptation is a deliberate design choice. |
| `"accessible authentication" --domain ux -n 3`                                                                   | Applied password-manager/paste support, labelled controls and native semantics. No cognitive puzzle should block judge access.                                                                                                     |
| `"dragging movements" --domain ux -n 3`                                                                          | Applied a keyboard and non-drag pointer alternative to authored dragging. Ignored the unrelated map-specific result.                                                                                                               |
| `"status messages live region" --domain ux -n 3`                                                                 | Applied contextual success/error status messages without moving focus or announcing every simulation frame.                                                                                                                        |
| `"forms focus responsive" --stack html-tailwind -n 3`                                                            | The result included Tailwind 4 guidance. Version-specific syntax was not adopted for the installed Tailwind 3 application.                                                                                                         |
| `"Tailwind 3 forms focus" --stack html-tailwind -n 3`                                                            | The narrower stack retry returned a legacy JIT migration note, not a useful implementation recipe for the requested interactions. Use existing-stack CSS/HTML semantics and verified web guidance instead.                         |

## Curated fallback

`DESIGN_SPEC.md` is the authored, project-specific design source of truth. It is clearly labelled a curated fallback, not an unmodified output from a successful design-system match.

It specifies warm paper, dark ink, green actions, restrained editorial titles, readable interface text, accurate diagrams, a visible time state, and one current learning instruction. These choices come from the product's audience and task. Applicable skill guidance informs spacing, feedback, focus, touch controls and progressive disclosure.

The rejected full-system recommendations are documented as rejected rather than persisted as an approved master. No private project values, original AI prompts, API keys or environment variables were submitted in these searches.

## Verification boundaries

The proposed color pairs were independently checked using the WCAG sRGB relative-luminance formula. A passing pair is not proof that every resulting screen is accessible. Real keyboard, browser, zoom, reduced-motion and screen-reader checks remain implementation gates.

The skill's 44 px target-size advice is adopted as a comfortable product target. The specification distinguishes this from WCAG 2.2 AA's 24 CSS px criterion and its exceptions.

Primary references:

- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/

No claimed skill recommendation substitutes for inspection of the real learning flow or testing the implemented result.

## Implemented application

The plan's notebook palette and information hierarchy are implemented in student-focus.css, teacher-studio.css and the shared style tokens. Headings use Georgia; body and forms use system fonts, so the app needs no remote font request. Student input has native numeric/range alternatives. Teacher Create/Review/Share and the student's one-step guidance use progressive disclosure. The visible physical clock and separate Now/Calculated outcome labels address the original temporal ambiguity.

Real Chromium tests now exercise these screens, keyboard actions, light/dark mode, narrow widths and automated axe scans. Final evidence and remaining manual checks are in TEST_REPORT.md. A curated design implementation is described here; no claim is made that the entire upstream skill's generated recommendation was adopted unchanged.

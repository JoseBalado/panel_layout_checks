# Panel layout findings

This file is the issue ledger for reviewed panel layout problems. Coverage status and untested states belong in [COVERAGE.md](COVERAGE.md); this file records what visibly collides or clips, in which scenario and language.

All findings below come from 1024 x 600 captures. They are candidate product issues until a layout change is implemented and the affected matrix is rerun.

## 1. `single-ready`

All 25 configured languages were rerun with the improved detector. The tested one-connector CCS ready configuration produced zero findings: no text clipping, text/icon intersections, or asset-loading failures.

## 2. `single-charging`

All 25 configured languages were rerun with the improved detector. It produced four raw findings in four languages; visual review confirmed two product issue candidates and classified two as detector-only edge contacts. The other 21 languages produced no findings.

### Confirmed charging heading collision

| Language | Text | Collision |
| --- | --- | --- |
| Hungarian (`hu`) | `Töltés folyamatban` | Additional-details button (`show_button_more.png`) |

### Detector-only heading contacts

| Language | Text | Classification |
| --- | --- | --- |
| Dutch (`nl`) | `Laadproces actief` | Text reaches 15.69 px into the button's soft shadow bounds, but remains visually clear |
| Polish (`pl`) | `Ładowanie` | 1.08 px edge contact; no visible collision |

### Vehicle-limitation text intersects the QR code

| Language | Text | Collision |
| --- | --- | --- |
| Lithuanian (`lt`) | `Automobilis riboja krovimo galią` | Mobile QR code |

The other 21 languages have no detector findings for this scenario.

## 3. `dual-charging`

This scenario shows one ready connector and one charging connector. In six languages, the ready connector's availability label reaches the CCS plug image.

| Language | Text | Collision |
| --- | --- | --- |
| Danish (`da`) | `Tilgængelig` | CCS plug (`plug_transparent_ccs2.png`) |
| Croatian (`hr`) | `Raspoloživo` | CCS plug (`plug_transparent_ccs2.png`) |
| Italian (`it`) | `Disponibile` | CCS plug (`plug_transparent_ccs2.png`) |
| Dutch (`nl`) | `Beschikbaar` | CCS plug (`plug_transparent_ccs2.png`) |
| Norwegian (`no`) | `Tilgjengelig` | CCS plug (`plug_transparent_ccs2.png`) |
| Slovak (`sk`) | `K dispozícii` | CCS plug (`plug_transparent_ccs2.png`) |

The other 19 languages have no detector findings for this scenario.

## 4. `reference-charging`

This scenario uses the same single-connector charging layout, so its existing reports reproduce the four language-specific detector results from `single-charging`:

- Hungarian (`hu`): `Töltés folyamatban` intersects the additional-details button.
- Dutch (`nl`): `Laadproces actief` reaches the button shadow bounds without a visible collision.
- Polish (`pl`): `Ładowanie` has an edge contact without a visible collision.
- Lithuanian (`lt`): `Automobilis riboja krovimo galią` intersects the mobile QR code.

It also deliberately uses the long connector name `Connector CCS or something`. This produces the same three stress findings in all 25 languages:

- The connector name is clipped.
- It intersects the vehicle-limitation icon.
- It intersects the language icon.

The long-name findings are retained as an intentional stress case, not classified as language-specific regressions.

## 5. `triple-ccs-charging`

Only English and Hungarian have been rendered and reviewed for this scenario.

### AC supplementary note intersects the plug

| Languages reviewed | Text | Collision |
| --- | --- | --- |
| English (`en`), Hungarian (`hu`) | `3.6 - 22 kW` | Middle AC plug (`plug_type2_middle_smaller.png`) |

The detector emits separate findings for `3.6 - 22` and its nested `kW` unit, but they represent one visual problem.

### Charging heading intersects the battery

| Language | Text | Collision |
| --- | --- | --- |
| Hungarian (`hu`) | `Töltés folyamatban` | Charging battery animation |

The other 23 languages have not yet been reviewed for this scenario.

## Evidence

For each captured scenario and language:

- Clean screenshot: `output/screenshots/<scenario>-<language>.png`
- Annotated screenshot: `output/screenshots/<scenario>-<language>-annotated.png`
- Machine-readable report: `output/reports/<scenario>-<language>.json`

The JSON reports are the source of truth for detector output. This ledger adds the human grouping and classification needed to avoid treating duplicate or intentional findings as separate product problems.

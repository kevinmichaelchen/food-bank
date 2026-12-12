# Partner town map

The order map groups synthetic agencies by the town in [partners.json](../../sample/partners.json). A town label marks a public geographic reference point. It says nothing about an agency’s street address, ZIP boundaries, service area or delivery route. Postal towns may extend beyond Census boundaries. The map includes whole places even where they cross or sit outside Montgomery County.

## Public-domain sources

- U.S. Census Bureau, [2026 TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html). The generator downloads the [Texas places](https://www2.census.gov/geo/tiger/TIGER2026/PLACE/tl_2026_48_place.zip) and [U.S. counties](https://www2.census.gov/geo/tiger/TIGER2026/COUNTY/tl_2026_us_county.zip) shapefiles, verifies their SHA-256 hashes and selects Montgomery County by GEOID 48339. Place anchors use Census internal points (INTPTLON and INTPTLAT).
- U.S. Geological Survey, [Geographic Names Information System](https://www.usgs.gov/us-board-on-geographic-names/download-gnis-data). Porter has no matching Texas Census place in this vintage. [porter.txt](porter.txt) preserves the header and the Montgomery County populated-place record from the November 2, 2026 [Texas domestic names file](https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_TX_Text.zip). Archive SHA-256 `cd0f744706260d53d4580d52c35fa7c4438418df82f400a68cdaad5856dd92ad`. This URL rolls forward, so regeneration uses the saved row.

| Town          | Source identifier | Representation                                                                                      |
| ------------- | ----------------- | --------------------------------------------------------------------------------------------------- |
| Conroe        | 4816432           | City                                                                                                |
| Magnolia      | 4846056           | City                                                                                                |
| Montgomery    | 4849128           | City                                                                                                |
| Pinehurst     | 4857596           | Census-designated place in Montgomery County. The separate city in Orange County has GEOID 4857608. |
| Porter        | GNIS 1344373      | Point at 30.1024397° N, 95.2296553° W                                                               |
| Richards      | 4861784           | Census-designated place in Grimes County                                                            |
| Spring        | 4869596           | Census-designated place                                                                             |
| The Woodlands | 4872656           | Census-designated place                                                                             |
| Willis        | 4879408           | City                                                                                                |

## Rebuild

From the project root, with uv, curl and the project’s pnpm dependencies installed, run

```sh
uv run scripts/maps/generate.py
pnpm exec oxfmt --check src/town-geometry.ts
```

The script pins Python 3.12, pyshp and Shapely. It downloads about 93 MB into temporary storage. Only the generated [town-geometry.ts](../../src/town-geometry.ts) is needed by the offline map. To compare the current GNIS record with the saved extract, run

```sh
archive=$(mktemp)
curl -fsSL https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_TX_Text.zip -o "$archive"
unzip -p "$archive" Text/DomesticNames_TX.txt | awk -F'|' 'NR==1 || $1=="1344373"' | tr -d '\r' | diff -u scripts/maps/porter.txt -
rm "$archive"
```

The north-up local equirectangular projection scales longitude by the cosine of the map’s midpoint latitude and fits the combined bounds into a 640 × 560 SVG. The generator simplifies shared place boundaries together at 0.7 SVG units, rounds to 0.01 units and validates non-overlap, internal points, frame margins and coverage of every sample town. The county outline is simplified separately. Use `fill-rule="evenodd"` to preserve interior holes. The short paths are display geometry only.

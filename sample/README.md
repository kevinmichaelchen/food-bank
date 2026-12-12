# Synthetic sample data

The eight CSV files are unmodified copies from the Houston Claude Community’s [December 2026 Impact Lab data pack](https://github.com/Houston-Claude-Community/impact-labs-december-2026/tree/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data). See the [data dictionary](https://github.com/Houston-Claude-Community/impact-labs-december-2026/blob/63eb55d12ff53873a324da889d8c2a4e170dfb4d/data/README.md) for field definitions and limits.

The partner calls in `p3_partner_calls_ILLUSTRATIVE.csv` are guesses. They cannot establish actual call volume, savings or outcomes.

Pantree uses two local references derived from the sample.

- `partners.json` maps synthetic agency IDs to agency type, town and ZIP code from `shared_partners.csv`.
- `catalog.json` includes manually expanded food names. The [catalog script](../analysis/catalog.py) generates the display reference and review lists.

# Bulk Import Inventory Research

## Decision: CSV format

- **Chosen**: Use the product-form fields as CSV headers, with pipe-separated values for multiple tags.
- **Rationale**: This covers inventory records without introducing fields the application cannot persist.
- **Alternatives considered**: A narrow required-only format would omit collection, tags, URLs, notes, and inventory IDs.

## Decision: Collection references

- **Chosen**: Create missing collections automatically, normalized by the existing case-insensitive lookup behavior.
- **Rationale**: The feature request explicitly requires collection names to be usable even when absent.
- **Alternatives considered**: Requiring existing collections or rejecting unknown collection names.

## Decision: Unknown brands and classifications

- **Chosen**: Report missing brands, nail-care types, or tags as row errors.
- **Rationale**: This avoids silently creating taxonomy values that may contain typos.
- **Alternatives considered**: Creating all missing taxonomy values automatically.

## Decision: Duplicate products

- **Chosen**: Skip matching brand/name products with a warning; reject duplicate inventory IDs.
- **Rationale**: This prevents accidental duplicate catalog entries while preserving unique inventory identifiers.
- **Alternatives considered**: Creating duplicates or updating existing products.

## Decision: Interrupted processing

- **Chosen**: Persist jobs and continue server-side, with restart recovery.
- **Rationale**: This provides reliable partial batches and avoids browser lifecycle coupling.
- **Alternatives considered**: Processing only during an active browser request or canceling on disconnect.

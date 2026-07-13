# Supabase Local Configuration & Migrations

This directory contains the local Supabase configuration, database migrations, and seed data for **SpeakFlow**.

## Structure

- `config.toml`: Supabase local development configuration.
- `migrations/`: Versioned, ordered SQL migrations (`<timestamp>_*.sql`).
- `seed.sql`: Initial reference data (learning goals, interests) seeded during local initialization.

## Important Note

For comprehensive setup instructions, schema documentation, and Row Level Security guidelines, refer to:

- [Supabase Setup Guide](../docs/SUPABASE_SETUP.md)
- [Database Schema Documentation](../docs/DATABASE_SCHEMA.md)
- [RLS Security Documentation](../docs/RLS_SECURITY.md)

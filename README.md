# Docker Microservice Boilerplate

Deployable starter stack with:

- `frontend`: Next.js 16 app
- `backend`: Node.js + Express API
- `postgres`: PostgreSQL database

## Quick start

1. Copy environment values:

   ```bash
   cp .env.example .env
   ```

2. Build and start all services:

   ```bash
   docker compose up --build
   ```

3. Open:
   - Frontend: `http://localhost:3000`
   - Backend health: `http://localhost:8000/api/health`

## Service layout

- `frontend`: public web UI and SSR pages.
- `backend`: API routes and DB connectivity.
- `postgres`: persistent relational storage (`postgres_data` volume).

## Development notes

- The frontend calls backend using:
  - Internal Docker URL: `BACKEND_INTERNAL_URL`
  - Public browser URL: `NEXT_PUBLIC_API_URL`
- Backend endpoints included:
  - `GET /api/health`
  - `GET /api/config`
  - `GET /api/tasks` (placeholder)
  - `GET /api/life-memory/taxonomies`
  - `GET/POST /api/life-memory/eras`
  - `GET/POST /api/life-memory/threads`
  - `GET/POST /api/life-memory/people`
  - `GET/POST /api/life-memory/locations`
  - `POST /api/life-memory/events`
  - `GET /api/life-memory/views/timeline`
  - `GET /api/life-memory/views/highlights`
  - `GET /api/life-memory/views/people/:personId`
  - `GET /api/life-memory/views/locations/:locationId`
  - `GET /api/life-memory/views/threads/:threadId`
  - `GET /api/life-memory/maintenance/duplicates?entity=people|locations`
  - `POST /api/life-memory/maintenance/merge-people`
  - `POST /api/life-memory/maintenance/merge-locations`
  - `GET /api/life-memory/export`

## Life Memory data consistency

This project now uses an `Era -> Year -> Event` model with optional overlapping `Thread`s:

- Event date precision is enforced with `date_type` (`exact`, `month_only`, `year_only`, `range`).
- Controlled taxonomies are seeded at startup:
  - `taxonomy_categories`
  - `relationship_types`
  - `location_types`
- Many-to-many links are normalized through junction tables:
  - `event_people`
  - `event_locations`
  - `event_threads`
  - `event_media`
- Deduplication helpers:
  - Duplicate scan endpoint (`/maintenance/duplicates`)
  - Merge endpoints for people and locations
- Durability:
  - Full JSON export endpoint (`/api/life-memory/export`)

## Frontend workflow

The landing page (`frontend/app/page.tsx`) now provides:

- Reference setup forms for `Era`, `Thread`, `Person`, and `Location`.
- Event creation form with required fields and date precision rules.
- Multi-link selectors for people, locations, and threads.
- Highlights panel and timeline listing.

## Customize later

- Add authentication and user-level data separation.
- Add media upload pipeline (S3/Cloudinary) and wire to `media_assets`.
- Add recurring review prompts and richer search (full-text or vector search).

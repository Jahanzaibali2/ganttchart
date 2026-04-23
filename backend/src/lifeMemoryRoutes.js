const express = require("express");
const { query, withTransaction } = require("./db");

const router = express.Router();

router.get("/taxonomies", async (_req, res) => {
  try {
    const [categories, relationshipTypes, locationTypes] = await Promise.all([
      query("SELECT code, label FROM taxonomy_categories ORDER BY label"),
      query("SELECT code, label FROM relationship_types ORDER BY label"),
      query("SELECT code, label FROM location_types ORDER BY label"),
    ]);

    res.status(200).json({
      categories: categories.rows,
      relationshipTypes: relationshipTypes.rows,
      locationTypes: locationTypes.rows,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/eras", async (_req, res) => {
  try {
    const result = await query(
      "SELECT id, slug, name, description, start_date, end_date, created_at, updated_at FROM eras ORDER BY start_date, name",
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/eras", async (req, res) => {
  const { slug, name, description = "", startDate, endDate = null } = req.body;
  if (!slug || !name || !startDate) {
    return res.status(400).json({ error: "slug, name, and startDate are required." });
  }

  try {
    const result = await query(
      `INSERT INTO eras (slug, name, description, start_date, end_date)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, slug, name, description, start_date, end_date, created_at, updated_at`,
      [slug, name, description, startDate, endDate],
    );
    res.status(201).json({ item: result.rows[0] });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/threads", async (_req, res) => {
  try {
    const result = await query(
      "SELECT id, slug, name, description, start_date, end_date, created_at, updated_at FROM threads ORDER BY name",
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/threads", async (req, res) => {
  const { slug, name, description = "", startDate = null, endDate = null } = req.body;
  if (!slug || !name) {
    return res.status(400).json({ error: "slug and name are required." });
  }

  try {
    const result = await query(
      `INSERT INTO threads (slug, name, description, start_date, end_date)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, slug, name, description, start_date, end_date, created_at, updated_at`,
      [slug, name, description, startDate, endDate],
    );
    res.status(201).json({ item: result.rows[0] });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/people", async (req, res) => {
  const search = req.query.search || "";
  try {
    const result = await query(
      `SELECT id, full_name, relationship_type, met_context, notes, created_at, updated_at
       FROM people
       WHERE $1::TEXT = '' OR full_name ILIKE '%' || $1 || '%'
       ORDER BY full_name`,
      [search],
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/people", async (req, res) => {
  const { fullName, relationshipType, metContext = "", notes = "" } = req.body;
  if (!fullName || !relationshipType) {
    return res.status(400).json({ error: "fullName and relationshipType are required." });
  }

  try {
    const result = await query(
      `INSERT INTO people (full_name, relationship_type, met_context, notes)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, relationship_type, met_context, notes, created_at, updated_at`,
      [fullName, relationshipType, metContext, notes],
    );
    res.status(201).json({ item: result.rows[0] });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/locations", async (req, res) => {
  const search = req.query.search || "";
  try {
    const result = await query(
      `SELECT id, name, country, city, location_type, notes, created_at, updated_at
       FROM locations
       WHERE $1::TEXT = '' OR name ILIKE '%' || $1 || '%'
       ORDER BY name`,
      [search],
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/locations", async (req, res) => {
  const { name, country = null, city = null, locationType, notes = "" } = req.body;
  if (!name || !locationType) {
    return res.status(400).json({ error: "name and locationType are required." });
  }

  try {
    const result = await query(
      `INSERT INTO locations (name, country, city, location_type, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, country, city, location_type, notes, created_at, updated_at`,
      [name, country, city, locationType, notes],
    );
    res.status(201).json({ item: result.rows[0] });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/events", async (req, res) => {
  const validationError = validateEventPayload(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const {
    eraId,
    title,
    description,
    category,
    dateType,
    dateYear = null,
    dateMonth = null,
    dateDay = null,
    rangeStart = null,
    rangeEnd = null,
    isHighlight = false,
    importance = 3,
    favoriteNote = "",
    personIds = [],
    locationIds = [],
    threadIds = [],
    mediaIds = [],
  } = req.body;

  try {
    const event = await withTransaction(async (client) => {
      const createdEvent = await client.query(
        `INSERT INTO events (
          era_id, title, description, category, date_type, date_year, date_month, date_day,
          range_start, range_end, is_highlight, importance, favorite_note
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING *`,
        [
          eraId,
          title,
          description,
          category,
          dateType,
          dateYear,
          dateMonth,
          dateDay,
          rangeStart,
          rangeEnd,
          isHighlight,
          importance,
          favoriteNote,
        ],
      );
      const eventId = createdEvent.rows[0].id;

      for (const personId of personIds) {
        await client.query(
          `INSERT INTO event_people (event_id, person_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [eventId, personId],
        );
      }
      for (const locationId of locationIds) {
        await client.query(
          `INSERT INTO event_locations (event_id, location_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [eventId, locationId],
        );
      }
      for (const threadId of threadIds) {
        await client.query(
          `INSERT INTO event_threads (event_id, thread_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [eventId, threadId],
        );
      }
      let mediaOrder = 0;
      for (const mediaId of mediaIds) {
        await client.query(
          `INSERT INTO event_media (event_id, media_id, display_order)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [eventId, mediaId, mediaOrder],
        );
        mediaOrder += 1;
      }

      return createdEvent.rows[0];
    });

    res.status(201).json({ item: event });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/views/timeline", async (req, res) => {
  const { year, eraId, threadId, highlightOnly } = req.query;
  try {
    const result = await query(
      `
      SELECT
        e.id,
        e.title,
        e.description,
        e.category,
        e.date_type,
        e.date_year,
        e.date_month,
        e.date_day,
        e.range_start,
        e.range_end,
        e.is_highlight,
        e.importance,
        e.favorite_note,
        er.name AS era_name,
        COALESCE(json_agg(DISTINCT t.name) FILTER (WHERE t.id IS NOT NULL), '[]') AS thread_names
      FROM events e
      JOIN eras er ON er.id = e.era_id
      LEFT JOIN event_threads et ON et.event_id = e.id
      LEFT JOIN threads t ON t.id = et.thread_id
      WHERE ($1::INT IS NULL OR e.date_year = $1 OR EXTRACT(YEAR FROM e.range_start) = $1 OR EXTRACT(YEAR FROM e.range_end) = $1)
        AND ($2::UUID IS NULL OR e.era_id = $2)
        AND ($3::UUID IS NULL OR EXISTS (
          SELECT 1 FROM event_threads et2 WHERE et2.event_id = e.id AND et2.thread_id = $3
        ))
        AND ($4::BOOLEAN IS FALSE OR e.is_highlight = TRUE)
      GROUP BY e.id, er.name
      ORDER BY COALESCE(e.range_start, make_date(e.date_year, COALESCE(e.date_month, 1), COALESCE(e.date_day, 1))) DESC, e.created_at DESC
      LIMIT 250
      `,
      [year ? Number(year) : null, eraId || null, threadId || null, highlightOnly === "true"],
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/views/highlights", async (req, res) => {
  const limit = Number(req.query.limit || 50);
  const eraId = req.query.eraId || null;
  const threadId = req.query.threadId || null;
  try {
    const result = await query(
      `
      SELECT
        e.id,
        e.title,
        e.description,
        e.importance,
        e.favorite_note,
        er.name AS era_name
      FROM events e
      JOIN eras er ON er.id = e.era_id
      WHERE e.is_highlight = TRUE
        AND ($1::UUID IS NULL OR e.era_id = $1)
        AND ($2::UUID IS NULL OR EXISTS (
          SELECT 1 FROM event_threads et WHERE et.event_id = e.id AND et.thread_id = $2
        ))
      ORDER BY e.importance DESC, e.created_at DESC
      LIMIT $3
      `,
      [eraId, threadId, Math.min(limit, 200)],
    );
    res.status(200).json({ items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/views/people/:personId", async (req, res) => {
  try {
    const [person, events] = await Promise.all([
      query(
        `SELECT id, full_name, relationship_type, met_context, notes
         FROM people WHERE id = $1`,
        [req.params.personId],
      ),
      query(
        `
        SELECT e.id, e.title, e.description, e.date_type, e.date_year, e.date_month, e.date_day, e.range_start, e.range_end, er.name AS era_name
        FROM event_people ep
        JOIN events e ON e.id = ep.event_id
        JOIN eras er ON er.id = e.era_id
        WHERE ep.person_id = $1
        ORDER BY COALESCE(e.range_start, make_date(e.date_year, COALESCE(e.date_month, 1), COALESCE(e.date_day, 1))) DESC
        `,
        [req.params.personId],
      ),
    ]);

    if (person.rows.length === 0) {
      return res.status(404).json({ error: "Person not found." });
    }

    res.status(200).json({
      person: person.rows[0],
      events: events.rows,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/views/locations/:locationId", async (req, res) => {
  try {
    const [location, events] = await Promise.all([
      query(
        `SELECT id, name, country, city, location_type, notes
         FROM locations WHERE id = $1`,
        [req.params.locationId],
      ),
      query(
        `
        SELECT e.id, e.title, e.description, e.date_type, e.date_year, e.date_month, e.date_day, e.range_start, e.range_end, er.name AS era_name
        FROM event_locations el
        JOIN events e ON e.id = el.event_id
        JOIN eras er ON er.id = e.era_id
        WHERE el.location_id = $1
        ORDER BY COALESCE(e.range_start, make_date(e.date_year, COALESCE(e.date_month, 1), COALESCE(e.date_day, 1))) DESC
        `,
        [req.params.locationId],
      ),
    ]);

    if (location.rows.length === 0) {
      return res.status(404).json({ error: "Location not found." });
    }

    res.status(200).json({
      location: location.rows[0],
      events: events.rows,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/views/threads/:threadId", async (req, res) => {
  try {
    const [thread, events, members] = await Promise.all([
      query(
        `SELECT id, slug, name, description, start_date, end_date
         FROM threads WHERE id = $1`,
        [req.params.threadId],
      ),
      query(
        `
        SELECT e.id, e.title, e.description, e.date_type, e.date_year, e.date_month, e.date_day, e.range_start, e.range_end, er.name AS era_name
        FROM event_threads et
        JOIN events e ON e.id = et.event_id
        JOIN eras er ON er.id = e.era_id
        WHERE et.thread_id = $1
        ORDER BY COALESCE(e.range_start, make_date(e.date_year, COALESCE(e.date_month, 1), COALESCE(e.date_day, 1))) DESC
        `,
        [req.params.threadId],
      ),
      query(
        `
        SELECT p.id, p.full_name, p.relationship_type
        FROM person_threads pt
        JOIN people p ON p.id = pt.person_id
        WHERE pt.thread_id = $1
        ORDER BY p.full_name
        `,
        [req.params.threadId],
      ),
    ]);

    if (thread.rows.length === 0) {
      return res.status(404).json({ error: "Thread not found." });
    }

    res.status(200).json({
      thread: thread.rows[0],
      events: events.rows,
      members: members.rows,
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/maintenance/duplicates", async (req, res) => {
  const entity = req.query.entity || "people";
  if (!["people", "locations"].includes(entity)) {
    return res.status(400).json({ error: "entity must be either people or locations." });
  }
  try {
    const result = await query(
      `
      SELECT normalized_name, COUNT(*)::INT AS duplicates
      FROM ${entity}
      GROUP BY normalized_name
      HAVING COUNT(*) > 1
      ORDER BY duplicates DESC, normalized_name
      `,
    );
    res.status(200).json({ entity, items: result.rows });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/maintenance/merge-people", async (req, res) => {
  const { sourceId, targetId } = req.body;
  if (!sourceId || !targetId || sourceId === targetId) {
    return res.status(400).json({ error: "sourceId and targetId are required and must be different." });
  }
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO event_people (event_id, person_id)
         SELECT event_id, $1 FROM event_people WHERE person_id = $2
         ON CONFLICT DO NOTHING`,
        [targetId, sourceId],
      );
      await client.query("DELETE FROM event_people WHERE person_id = $1", [sourceId]);

      await client.query(
        `INSERT INTO person_threads (person_id, thread_id, start_date, end_date, notes)
         SELECT $1, thread_id, start_date, end_date, notes FROM person_threads WHERE person_id = $2
         ON CONFLICT DO NOTHING`,
        [targetId, sourceId],
      );
      await client.query("DELETE FROM person_threads WHERE person_id = $1", [sourceId]);
      await client.query("DELETE FROM people WHERE id = $1", [sourceId]);
    });
    res.status(200).json({ status: "ok" });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.post("/maintenance/merge-locations", async (req, res) => {
  const { sourceId, targetId } = req.body;
  if (!sourceId || !targetId || sourceId === targetId) {
    return res.status(400).json({ error: "sourceId and targetId are required and must be different." });
  }
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO event_locations (event_id, location_id)
         SELECT event_id, $1 FROM event_locations WHERE location_id = $2
         ON CONFLICT DO NOTHING`,
        [targetId, sourceId],
      );
      await client.query("DELETE FROM event_locations WHERE location_id = $1", [sourceId]);
      await client.query("DELETE FROM locations WHERE id = $1", [sourceId]);
    });
    res.status(200).json({ status: "ok" });
  } catch (error) {
    respondWithError(res, error);
  }
});

router.get("/export", async (_req, res) => {
  try {
    const [eras, threads, people, locations, media, events] = await Promise.all([
      query("SELECT * FROM eras ORDER BY start_date, name"),
      query("SELECT * FROM threads ORDER BY name"),
      query("SELECT * FROM people ORDER BY full_name"),
      query("SELECT * FROM locations ORDER BY name"),
      query("SELECT * FROM media_assets ORDER BY created_at"),
      query("SELECT * FROM events ORDER BY created_at"),
    ]);

    const [eventPeople, eventLocations, eventThreads, eventMedia, personThreads] = await Promise.all([
      query("SELECT * FROM event_people ORDER BY created_at"),
      query("SELECT * FROM event_locations ORDER BY created_at"),
      query("SELECT * FROM event_threads ORDER BY created_at"),
      query("SELECT * FROM event_media ORDER BY created_at"),
      query("SELECT * FROM person_threads ORDER BY created_at"),
    ]);

    res.status(200).json({
      exportedAt: new Date().toISOString(),
      eras: eras.rows,
      threads: threads.rows,
      people: people.rows,
      locations: locations.rows,
      media: media.rows,
      events: events.rows,
      relations: {
        eventPeople: eventPeople.rows,
        eventLocations: eventLocations.rows,
        eventThreads: eventThreads.rows,
        eventMedia: eventMedia.rows,
        personThreads: personThreads.rows,
      },
    });
  } catch (error) {
    respondWithError(res, error);
  }
});

function validateEventPayload(payload) {
  if (!payload.eraId || !payload.title || !payload.description || !payload.category || !payload.dateType) {
    return "eraId, title, description, category, and dateType are required.";
  }
  if (!["exact", "month_only", "year_only", "range"].includes(payload.dateType)) {
    return "dateType must be exact, month_only, year_only, or range.";
  }
  if (payload.dateType === "exact" && (!payload.dateYear || !payload.dateMonth || !payload.dateDay)) {
    return "Exact date events require dateYear, dateMonth, and dateDay.";
  }
  if (payload.dateType === "month_only" && (!payload.dateYear || !payload.dateMonth)) {
    return "Month-only events require dateYear and dateMonth.";
  }
  if (payload.dateType === "year_only" && !payload.dateYear) {
    return "Year-only events require dateYear.";
  }
  if (payload.dateType === "range" && (!payload.rangeStart || !payload.rangeEnd)) {
    return "Range events require rangeStart and rangeEnd.";
  }
  return null;
}

function respondWithError(res, error) {
  res.status(500).json({
    error: error.message || "Unexpected server error.",
  });
}

module.exports = {
  lifeMemoryRouter: router,
};

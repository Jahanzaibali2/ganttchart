const { query } = require("./db");

const categorySeeds = [
  ["academics", "Academics"],
  ["sports", "Sports"],
  ["travel", "Travel"],
  ["relationship", "Relationship"],
  ["family", "Family"],
  ["career", "Career"],
  ["health", "Health"],
  ["milestone", "Milestone"],
  ["other", "Other"],
];

const relationshipTypeSeeds = [
  ["family", "Family"],
  ["friend", "Friend"],
  ["classmate", "Classmate"],
  ["teammate", "Teammate"],
  ["mentor", "Mentor"],
  ["colleague", "Colleague"],
  ["partner", "Partner"],
  ["other", "Other"],
];

const locationTypeSeeds = [
  ["country", "Country"],
  ["city", "City"],
  ["school", "School"],
  ["university", "University"],
  ["home", "Home"],
  ["venue", "Venue"],
  ["other", "Other"],
];

async function initializeLifeMemorySchema() {
  await query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
  await query(`
    CREATE TABLE IF NOT EXISTS taxonomy_categories (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS relationship_types (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS location_types (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS eras (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_date DATE NOT NULL,
      end_date DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT eras_date_range_chk CHECK (end_date IS NULL OR start_date <= end_date)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS threads (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_date DATE,
      end_date DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT threads_date_range_chk CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS people (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      full_name TEXT NOT NULL,
      normalized_name TEXT GENERATED ALWAYS AS (LOWER(REGEXP_REPLACE(full_name, '\\s+', ' ', 'g'))) STORED,
      relationship_type TEXT NOT NULL REFERENCES relationship_types(code),
      met_context TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS people_normalized_name_uidx ON people (normalized_name)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS locations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      normalized_name TEXT GENERATED ALWAYS AS (LOWER(REGEXP_REPLACE(name, '\\s+', ' ', 'g'))) STORED,
      country TEXT,
      city TEXT,
      location_type TEXT NOT NULL REFERENCES location_types(code),
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS locations_normalized_name_uidx ON locations (normalized_name)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS media_assets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      media_url TEXT NOT NULL UNIQUE,
      media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video', 'document')),
      caption TEXT NOT NULL DEFAULT '',
      taken_on DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      era_id UUID NOT NULL REFERENCES eras(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL REFERENCES taxonomy_categories(code),
      date_type TEXT NOT NULL CHECK (date_type IN ('exact', 'month_only', 'year_only', 'range')),
      date_year INTEGER,
      date_month SMALLINT,
      date_day SMALLINT,
      range_start DATE,
      range_end DATE,
      is_highlight BOOLEAN NOT NULL DEFAULT FALSE,
      importance SMALLINT NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
      favorite_note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT event_date_precision_chk CHECK (
        (date_type = 'exact'
          AND date_year BETWEEN 1900 AND 2200
          AND date_month BETWEEN 1 AND 12
          AND date_day BETWEEN 1 AND 31
          AND range_start IS NULL
          AND range_end IS NULL)
        OR
        (date_type = 'month_only'
          AND date_year BETWEEN 1900 AND 2200
          AND date_month BETWEEN 1 AND 12
          AND date_day IS NULL
          AND range_start IS NULL
          AND range_end IS NULL)
        OR
        (date_type = 'year_only'
          AND date_year BETWEEN 1900 AND 2200
          AND date_month IS NULL
          AND date_day IS NULL
          AND range_start IS NULL
          AND range_end IS NULL)
        OR
        (date_type = 'range'
          AND date_year IS NULL
          AND date_month IS NULL
          AND date_day IS NULL
          AND range_start IS NOT NULL
          AND range_end IS NOT NULL
          AND range_start <= range_end)
      )
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS event_people (
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      person_id UUID NOT NULL REFERENCES people(id) ON DELETE RESTRICT,
      role_note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (event_id, person_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS event_locations (
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      location_id UUID NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
      is_primary BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (event_id, location_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS event_threads (
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      thread_id UUID NOT NULL REFERENCES threads(id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (event_id, thread_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS event_media (
      event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      media_id UUID NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (event_id, media_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS person_threads (
      person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      thread_id UUID NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      start_date DATE,
      end_date DATE,
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (person_id, thread_id),
      CONSTRAINT person_threads_date_range_chk CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
    )
  `);

  await seedLookupTable("taxonomy_categories", categorySeeds);
  await seedLookupTable("relationship_types", relationshipTypeSeeds);
  await seedLookupTable("location_types", locationTypeSeeds);
  await seedStarterData();
}

async function seedLookupTable(tableName, rows) {
  for (const [code, label] of rows) {
    await query(
      `INSERT INTO ${tableName} (code, label) VALUES ($1, $2) ON CONFLICT (code) DO UPDATE SET label = EXCLUDED.label`,
      [code, label],
    );
  }
}

async function seedStarterData() {
  const countResult = await query("SELECT COUNT(*)::INT AS count FROM events");
  if (countResult.rows[0].count > 0) {
    return;
  }

  const schoolEraId = await upsertEra({
    slug: "school_2006_2019",
    name: "School",
    description: "13-year school chapter with friendships, sports, and early milestones.",
    startDate: "2006-01-01",
    endDate: "2019-12-31",
  });
  const collegeEraId = await upsertEra({
    slug: "college_2020_2022",
    name: "College",
    description: "2-year college chapter with academics and parallel football journeys.",
    startDate: "2020-01-01",
    endDate: "2022-12-31",
  });
  await upsertEra({
    slug: "gap_year_2019_2020",
    name: "Gap Year",
    description: "Transition year between school and college.",
    startDate: "2019-01-01",
    endDate: "2020-12-31",
  });
  const universityEraId = await upsertEra({
    slug: "university_2022_2026",
    name: "University",
    description: "4-year university chapter with growth, travel, and major memories.",
    startDate: "2022-01-01",
    endDate: "2026-12-31",
  });
  await upsertEra({
    slug: "present",
    name: "Present",
    description: "Current chapter and ongoing life timeline.",
    startDate: "2026-01-01",
    endDate: null,
  });

  const dreamworldThreadId = await upsertThread({
    slug: "dreamworld_football_team",
    name: "Dreamworld Football Team",
    description: "Leisure league team that ran in parallel with college life.",
    startDate: "2020-01-01",
    endDate: "2024-12-31",
  });
  const kamikazeThreadId = await upsertThread({
    slug: "kamikaze_fc",
    name: "Kamikaze FC",
    description: "Neighborhood team and a legendary long-running memory thread.",
    startDate: "2016-01-01",
    endDate: "2025-12-31",
  });

  const captainFriendId = await upsertPerson({
    fullName: "Team Captain Friend",
    relationshipType: "teammate",
    metContext: "Met during college football and neighborhood leagues.",
    notes: "Represents close teammates in your football era.",
  });
  const collegeFriendId = await upsertPerson({
    fullName: "College Best Friend",
    relationshipType: "classmate",
    metContext: "Met during college.",
    notes: "Represents important college friendships.",
  });
  const mentorId = await upsertPerson({
    fullName: "Sports Mentor",
    relationshipType: "mentor",
    metContext: "Coached and advised through football years.",
    notes: "Mentor figure during competitive growth.",
  });

  const ormaraLocationId = await upsertLocation({
    name: "Ormara",
    country: "Pakistan",
    city: "Ormara",
    locationType: "city",
    notes: "Camp destination with Kamikaze FC in Balochistan.",
  });
  const balochistanLocationId = await upsertLocation({
    name: "Balochistan",
    country: "Pakistan",
    city: null,
    locationType: "country",
    notes: "Region tied to memorable team travel.",
  });
  const collegeCampusLocationId = await upsertLocation({
    name: "College Campus",
    country: "Pakistan",
    city: null,
    locationType: "school",
    notes: "Core location for college chapter memories.",
  });

  const mediaId = await upsertMedia({
    mediaUrl: "https://images.unsplash.com/photo-1522778526097-ce0a22ceb253",
    mediaType: "image",
    caption: "Starter seeded memory photo placeholder.",
    takenOn: "2021-03-10",
  });

  const collegeDualLifeEventId = await upsertEvent({
    eraId: collegeEraId,
    title: "Balancing college with two football families",
    description:
      "During college, life ran on overlapping tracks: classes by day, Dreamworld Football Team league leadership, and neighborhood sessions with Kamikaze FC.",
    category: "sports",
    dateType: "month_only",
    dateYear: 2021,
    dateMonth: 10,
    dateDay: null,
    rangeStart: null,
    rangeEnd: null,
    isHighlight: true,
    importance: 5,
    favoriteNote: "One of the defining periods where academics and football identity merged.",
  });

  const ormaraCampEventId = await upsertEvent({
    eraId: collegeEraId,
    title: "Kamikaze FC Ormara camp in Balochistan",
    description:
      "A legendary team trip where Kamikaze FC camped in Ormara, Balochistan. It stood out as a deep bonding memory while college life was ongoing.",
    category: "travel",
    dateType: "range",
    dateYear: null,
    dateMonth: null,
    dateDay: null,
    rangeStart: "2021-03-10",
    rangeEnd: "2021-03-13",
    isHighlight: true,
    importance: 5,
    favoriteNote: "Ormara camp is a top-tier unforgettable memory.",
  });

  const universityMilestoneEventId = await upsertEvent({
    eraId: universityEraId,
    title: "University chapter kickoff",
    description: "Started university with stronger self-awareness from school, college, and football experiences.",
    category: "milestone",
    dateType: "year_only",
    dateYear: 2022,
    dateMonth: null,
    dateDay: null,
    rangeStart: null,
    rangeEnd: null,
    isHighlight: false,
    importance: 4,
    favoriteNote: "",
  });

  await query(
    "INSERT INTO event_people (event_id, person_id) VALUES ($1, $2), ($1, $3), ($1, $4) ON CONFLICT DO NOTHING",
    [collegeDualLifeEventId, captainFriendId, collegeFriendId, mentorId],
  );
  await query(
    "INSERT INTO event_people (event_id, person_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING",
    [ormaraCampEventId, captainFriendId, mentorId],
  );
  await query(
    "INSERT INTO event_people (event_id, person_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [universityMilestoneEventId, collegeFriendId],
  );

  await query(
    "INSERT INTO event_locations (event_id, location_id, is_primary) VALUES ($1, $2, TRUE), ($1, $3, FALSE) ON CONFLICT DO NOTHING",
    [ormaraCampEventId, ormaraLocationId, balochistanLocationId],
  );
  await query(
    "INSERT INTO event_locations (event_id, location_id, is_primary) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING",
    [collegeDualLifeEventId, collegeCampusLocationId],
  );

  await query(
    "INSERT INTO event_threads (event_id, thread_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING",
    [collegeDualLifeEventId, dreamworldThreadId, kamikazeThreadId],
  );
  await query(
    "INSERT INTO event_threads (event_id, thread_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [ormaraCampEventId, kamikazeThreadId],
  );

  await query(
    "INSERT INTO event_media (event_id, media_id, display_order) VALUES ($1, $2, 0), ($3, $2, 0) ON CONFLICT DO NOTHING",
    [collegeDualLifeEventId, mediaId, ormaraCampEventId],
  );

  await query(
    `INSERT INTO person_threads (person_id, thread_id, start_date, end_date, notes)
     VALUES
       ($1, $3, '2020-01-01', '2024-12-31', 'Dreamworld teammate'),
       ($1, $4, '2018-01-01', '2025-12-31', 'Kamikaze core member'),
       ($2, $3, '2020-01-01', '2022-12-31', 'College friend in football circles')
     ON CONFLICT DO NOTHING`,
    [captainFriendId, collegeFriendId, dreamworldThreadId, kamikazeThreadId],
  );

  await query(
    "UPDATE eras SET description = description WHERE id IN ($1, $2, $3)",
    [schoolEraId, collegeEraId, universityEraId],
  );
}

async function upsertEra({ slug, name, description, startDate, endDate }) {
  const result = await query(
    `INSERT INTO eras (slug, name, description, start_date, end_date)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (slug) DO UPDATE
     SET name = EXCLUDED.name,
         description = EXCLUDED.description,
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         updated_at = NOW()
     RETURNING id`,
    [slug, name, description, startDate, endDate],
  );
  return result.rows[0].id;
}

async function upsertThread({ slug, name, description, startDate, endDate }) {
  const result = await query(
    `INSERT INTO threads (slug, name, description, start_date, end_date)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (slug) DO UPDATE
     SET name = EXCLUDED.name,
         description = EXCLUDED.description,
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         updated_at = NOW()
     RETURNING id`,
    [slug, name, description, startDate, endDate],
  );
  return result.rows[0].id;
}

async function upsertPerson({ fullName, relationshipType, metContext, notes }) {
  const result = await query(
    `INSERT INTO people (full_name, relationship_type, met_context, notes)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (normalized_name) DO UPDATE
     SET full_name = EXCLUDED.full_name,
         relationship_type = EXCLUDED.relationship_type,
         met_context = EXCLUDED.met_context,
         notes = EXCLUDED.notes,
         updated_at = NOW()
     RETURNING id`,
    [fullName, relationshipType, metContext, notes],
  );
  return result.rows[0].id;
}

async function upsertLocation({ name, country, city, locationType, notes }) {
  const result = await query(
    `INSERT INTO locations (name, country, city, location_type, notes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (normalized_name) DO UPDATE
     SET name = EXCLUDED.name,
         country = EXCLUDED.country,
         city = EXCLUDED.city,
         location_type = EXCLUDED.location_type,
         notes = EXCLUDED.notes,
         updated_at = NOW()
     RETURNING id`,
    [name, country, city, locationType, notes],
  );
  return result.rows[0].id;
}

async function upsertMedia({ mediaUrl, mediaType, caption, takenOn }) {
  const result = await query(
    `INSERT INTO media_assets (media_url, media_type, caption, taken_on)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (media_url) DO UPDATE
     SET media_type = EXCLUDED.media_type,
         caption = EXCLUDED.caption,
         taken_on = EXCLUDED.taken_on,
         updated_at = NOW()
     RETURNING id`,
    [mediaUrl, mediaType, caption, takenOn],
  );
  return result.rows[0].id;
}

async function upsertEvent({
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
}) {
  const updateResult = await query(
    `UPDATE events
     SET era_id = $2,
         description = $3,
         category = $4,
         date_type = $5,
         date_year = $6,
         date_month = $7,
         date_day = $8,
         range_start = $9,
         range_end = $10,
         is_highlight = $11,
         importance = $12,
         favorite_note = $13,
         updated_at = NOW()
     WHERE title = $1
     RETURNING id`,
    [
      title,
      eraId,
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
  if (updateResult.rows.length > 0) {
    return updateResult.rows[0].id;
  }

  const insertResult = await query(
    `INSERT INTO events (
      era_id, title, description, category, date_type, date_year, date_month, date_day,
      range_start, range_end, is_highlight, importance, favorite_note
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING id`,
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
  return insertResult.rows[0].id;
}

module.exports = {
  initializeLifeMemorySchema,
};

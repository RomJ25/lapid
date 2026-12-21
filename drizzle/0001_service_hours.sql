CREATE TABLE IF NOT EXISTS service_hours (
  hour INTEGER NOT NULL CHECK (hour % 3600000 = 0),
  category TEXT NOT NULL,
  checks INTEGER NOT NULL CHECK (checks BETWEEN 1 AND 60),
  total REAL NOT NULL CHECK (total >= 0),
  peak REAL NOT NULL CHECK (peak >= 0),
  last_slot INTEGER NOT NULL CHECK (last_slot >= hour AND last_slot < hour+3600000),
  PRIMARY KEY (hour, category)
) WITHOUT ROWID;

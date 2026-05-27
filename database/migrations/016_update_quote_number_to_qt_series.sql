CREATE TABLE IF NOT EXISTS quote_number_global_sequence (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_number INTEGER NOT NULL DEFAULT 0
);

INSERT INTO quote_number_global_sequence (id, last_number)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  max_qt INTEGER;
BEGIN
  SELECT COALESCE(MAX((regexp_match(quote_number, '^QT([0-9]+)$'))[1]::INTEGER), 0)
  INTO max_qt
  FROM quotations;

  UPDATE quote_number_global_sequence
  SET last_number = GREATEST(last_number, max_qt)
  WHERE id = 1;
END $$;

CREATE OR REPLACE FUNCTION get_next_quote_number()
RETURNS VARCHAR(50)
AS $$
DECLARE
  next_number INTEGER;
BEGIN
  UPDATE quote_number_global_sequence
  SET last_number = last_number + 1
  WHERE id = 1
  RETURNING last_number INTO next_number;

  RETURN 'QT' || LPAD(next_number::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

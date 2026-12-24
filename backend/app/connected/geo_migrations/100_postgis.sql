-- PostGIS must have been installed by the database administrator in this database.
-- Source coordinates remain the existing validated JSON profile; no data duplication.
CREATE OR REPLACE FUNCTION swad_rest_point(profile_text text) RETURNS geography
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT CASE WHEN jsonb_typeof(profile_text::jsonb#>'{coordinates,lat}')='number'
               AND jsonb_typeof(profile_text::jsonb#>'{coordinates,lng}')='number'
 THEN CASE WHEN (profile_text::jsonb#>>'{coordinates,lat}')::numeric BETWEEN -90 AND 90
             AND (profile_text::jsonb#>>'{coordinates,lng}')::numeric BETWEEN -180 AND 180
 THEN ST_SetSRID(ST_MakePoint((profile_text::jsonb#>>'{coordinates,lng}')::double precision,
                           (profile_text::jsonb#>>'{coordinates,lat}')::double precision),4326)::geography END END
$$;
CREATE INDEX IF NOT EXISTS restaurants_geo_gist ON restaurants USING GIST(swad_rest_point(profile))
 WHERE status='approved';

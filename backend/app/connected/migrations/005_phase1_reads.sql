-- Scope keyset reads and selective status/date queries. No destructive DDL.
CREATE INDEX IF NOT EXISTS orders_status_page ON orders(status,id DESC);
CREATE INDEX IF NOT EXISTS orders_rest_status_page ON orders(restaurant_id,status,id DESC);
CREATE INDEX IF NOT EXISTS orders_customer_status_page ON orders(customer_id,status,id DESC);
CREATE INDEX IF NOT EXISTS orders_rest_created ON orders(restaurant_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS restaurants_status_page ON restaurants(status,id DESC);
CREATE INDEX IF NOT EXISTS rider_kyc_page ON rider_profiles(kyc,user_id DESC);
CREATE INDEX IF NOT EXISTS rider_online_city_page ON rider_profiles(swad_city(profile::jsonb->>'city'),user_id DESC) WHERE online=1 AND kyc='verified';
CREATE INDEX IF NOT EXISTS tickets_status_page ON tickets(status,id DESC);
CREATE INDEX IF NOT EXISTS tickets_user_page ON tickets(user_id,id DESC);
CREATE INDEX IF NOT EXISTS restaurant_resources_scope_page ON restaurant_resources(restaurant_id,kind,id DESC);
CREATE INDEX IF NOT EXISTS dishes_section_page ON dishes(restaurant_id,(data::jsonb->>'sec'),id DESC) WHERE deleted=0;
CREATE INDEX IF NOT EXISTS dishes_stock_page ON dishes(restaurant_id,(data::jsonb->>'on'),id DESC) WHERE deleted=0;
-- Invalidation is a best-effort commit-bound hint, never a global revision-row
-- lock across order/stock writes. TTL remains the safety net during outages.
CREATE OR REPLACE FUNCTION swad_catalogue_signal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM swad_signal('catalogue',NULL,'','cache');
  RETURN NULL;
END $$;
DO $$ DECLARE tbl text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['restaurants','dishes','dish_inventory','restaurant_resources','ratings','platform_settings'] LOOP
   EXECUTE format('CREATE TRIGGER swad_catalogue_changed AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH STATEMENT EXECUTE FUNCTION swad_catalogue_signal()',tbl);
 END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS orders_rider_delivered_at ON orders(rider_id,delivered_at DESC) WHERE status='delivered';

BEGIN;
ALTER TABLE users
 ADD COLUMN name text NOT NULL DEFAULT '' CHECK(length(name)<=80),
 ADD COLUMN phone text NOT NULL DEFAULT '' CHECK(length(phone)<=25),
 ADD COLUMN city text NOT NULL DEFAULT '' CHECK(length(city)<=80),
 ADD COLUMN language text NOT NULL DEFAULT 'English' CHECK(language IN ('English','Hindi','Hinglish'));
COMMIT;

-- Fictional users for local development only. Password for both: fictional-demo-pass
BEGIN;
INSERT INTO users (id, email, password_hash) VALUES
 ('00000000-0000-4000-8000-000000000001', 'asha@example.test',
  '$argon2id$v=19$m=65536,t=3,p=4$41e9UynMSOzGOwg+2298aA$WEzSfTwopHtvmbleO+PLZpXeCOU7oF471+EQeTF3MMk'),
 ('00000000-0000-4000-8000-000000000002', 'ravi@example.test',
  '$argon2id$v=19$m=65536,t=3,p=4$YdXrhuhpP4KAVD7X8jjlsg$GA7Vs6ZptB7lZPPMCDOD/TCfOkp0HGCEymHXh+iImdk');
INSERT INTO messages (owner_id, persona, role, body) VALUES
 ('00000000-0000-4000-8000-000000000001', 'companion', 'user', 'Hi, aaj ka din accha tha'),
 ('00000000-0000-4000-8000-000000000001', 'companion', 'assistant', '[Demo] Sunkar accha laga!'),
 ('00000000-0000-4000-8000-000000000002', 'coach', 'user', 'Mujhe interview ki tayari karni hai'),
 ('00000000-0000-4000-8000-000000000002', 'coach', 'assistant', '[Demo] Aaj ka goal kya hai?');
INSERT INTO memories (owner_id, body) VALUES
 ('00000000-0000-4000-8000-000000000001', 'Keys in the top drawer');
COMMIT;

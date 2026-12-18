-- Seed 4 difficulty tier presets
insert into difficulties (tier, label, check_count, description)
values
  ('easy', 'Easy', 6, '6 foundational hardening checks'),
  ('medium', 'Medium', 30, '30 intermediate hardening checks'),
  ('hard', 'Hard', 50, '50 comprehensive hardening checks'),
  ('fitcom', 'FITCOM', 50, '50 competition-grade hardening checks')
on conflict (tier) do update set
  label = excluded.label,
  check_count = excluded.check_count,
  description = excluded.description;

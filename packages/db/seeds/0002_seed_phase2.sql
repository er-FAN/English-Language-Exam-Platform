-- Phase 2 Seed Data: Core tags and sample reading passage
INSERT INTO tags (kind, slug, label_en, label_fa) VALUES
  ('sub_skill', 'tenses', 'Verb Tenses', 'زمان‌های فعل'),
  ('sub_skill', 'conditionals', 'Conditionals', 'جملات شرطی'),
  ('sub_skill', 'collocations', 'Collocations', 'هم‌آیی‌ها'),
  ('sub_skill', 'inference', 'Inference', 'استنباط معنا'),
  ('topic', 'climate', 'Environment & Climate', 'محیط زیست و اقلیم')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO passages (id, type, title, content_html_sanitized, cefr_level, word_count) VALUES
  ('20000000-0000-4000-8000-000000000001', 'reading', 'Urban Micro-Forests', '<p>Cities across temperate climates have begun planting dense native plots known as micro-forests. Within three years, these pockets lower afternoon pavement temperatures by up to 4 degrees Celsius and increase local pollinator counts.</p>', 'B2', 35)
ON CONFLICT DO NOTHING;

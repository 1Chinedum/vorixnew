-- Default storefront content (identical to the text already on the website) so nothing changes until the owner edits it.
insert into public.store_settings(key, value) values
  ('store_name','VORIX'), ('contact_email',''), ('phone','+234 808 532 8076'), ('whatsapp_number','2348085328076'),
  ('instagram_url','https://www.instagram.com/'), ('tiktok_url','https://www.tiktok.com/'), ('facebook_url','https://www.facebook.com/'),
  ('discount_percent','20'), ('delivery_fee',''), ('low_stock_threshold','5')
on conflict (key) do nothing;

insert into public.homepage_sections(key, title, content, is_published, display_order) values
  ('announcement','Announcement bar','{"text":"","link_label":"","link_url":""}', false, 0),
  ('hero','Hero banner','{"eyebrow":"The new standard of style","line1":"WEAR YOUR","line2":"IDENTITY.","subheading":"Discover a new expression of everyday fashion. Explore carefully selected styles designed to make every appearance count.","primary_label":"Explore Collection","primary_url":"collections.html","secondary_label":"Discover VORIX","secondary_url":"about.html","caption":"VORIX — The Collection"}', true, 1),
  ('marquee','Scrolling banner text','{"words":["WEAR YOUR IDENTITY","VORIX","THE COLLECTION"]}', true, 2),
  ('collections','Collections heading','{"eyebrow":"N°02 / Collections","heading":"Shop by collection"}', true, 3),
  ('featured','Featured heading','{"eyebrow":"N°03 / Featured","heading":"Featured pieces"}', true, 4),
  ('brand','Brand story','{"eyebrow":"N°04 / The Brand","heading":"The VORIX point of view","text":"VORIX is built on a simple idea: what you wear should say something true about you. Our pieces pair everyday ease with a confident, contemporary edge, so you can dress with intent, whatever the day brings.","cta_label":"About VORIX","cta_url":"about.html"}', true, 5),
  ('cta','Closing call to action','{"heading":"Find your next piece.","text":"Browse the collection, then message us on WhatsApp to order.","primary_label":"Explore Collection","primary_url":"collections.html","secondary_label":"Contact Us","secondary_url":"contact.html"}', true, 6)
on conflict (key) do nothing;

insert into public.content_pages(slug, title, body_html, is_published, show_in_footer) values
  ('about','About','', false, false), ('contact','Contact','', false, false)
on conflict (slug) do nothing;

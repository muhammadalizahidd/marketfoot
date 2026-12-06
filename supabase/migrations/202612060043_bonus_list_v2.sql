-- Client, 6 Dec 2026: the bonus list becomes eight bonuses (Football champagne, Caviar en stock, La chatte à Dédé,
-- Here we go, Sorti du frigo, Prime time, Draps propres, Le Cholismo). Le Turpin, Clean Sheets and Fergie Time leave
-- the game. The old ids stay allowed so plays already stored keep their history.
alter table public.bonus_plays drop constraint if exists bonus_plays_bonus_id_check;
alter table public.bonus_plays add constraint bonus_plays_bonus_id_check check (bonus_id in (
  'football-champagne', 'caviar-en-stock', 'la-chatte-a-dede', 'here-we-go', 'sorti-du-frigo', 'prime-time', 'draps-propres', 'cholismo',
  -- retired, kept for stored history only
  'turpin', 'clean-sheets', 'fergie-time'
));

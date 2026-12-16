-- Expense tracker demo table (for the "Expense tracker" template).
-- Run once: Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- DEMO ONLY: these policies let anyone with the app read and add expenses.
-- For a real app, add sign-in and a user_id column (see docs/BACKENDS.md).

create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  title text not null,
  amount numeric not null check (amount >= 0),
  category text not null,
  month text not null
);

alter table public.expenses enable row level security;

drop policy if exists "Demo: anyone can read expenses" on public.expenses;
create policy "Demo: anyone can read expenses" on public.expenses
  for select to anon, authenticated using (true);

drop policy if exists "Demo: anyone can add expenses" on public.expenses;
create policy "Demo: anyone can add expenses" on public.expenses
  for insert to anon, authenticated with check (true);

-- Sample expenses for three months (added only when the table is empty).
insert into public.expenses (title, amount, category, month)
select * from (values
  ('House rent',            15000, 'Rent',     'October 2026'),
  ('Groceries - BigBasket',  3200, 'Food',     'October 2026'),
  ('Swiggy orders',          1850, 'Food',     'October 2026'),
  ('Electricity bill',       1450, 'Bills',    'October 2026'),
  ('Mobile + internet',       999, 'Bills',    'October 2026'),
  ('Petrol',                 2400, 'Travel',   'October 2026'),
  ('Diwali shopping',        6500, 'Shopping', 'October 2026'),
  ('House rent',            15000, 'Rent',     'November 2026'),
  ('Groceries - DMart',      2900, 'Food',     'November 2026'),
  ('Zomato orders',          2150, 'Food',     'November 2026'),
  ('Electricity bill',       1250, 'Bills',    'November 2026'),
  ('Train tickets',          1800, 'Travel',   'November 2026'),
  ('Doctor visit + medicines', 1200, 'Health', 'November 2026'),
  ('House rent',            15000, 'Rent',     'December 2026'),
  ('Groceries',              3400, 'Food',     'December 2026'),
  ('Restaurant dinner',      1600, 'Food',     'December 2026'),
  ('Water + gas bill',        850, 'Bills',    'December 2026'),
  ('Cab rides',              1300, 'Travel',   'December 2026'),
  ('Winter jacket',          2800, 'Shopping', 'December 2026'),
  ('Gym membership',         1500, 'Health',   'December 2026')
) as v(title, amount, category, month)
where not exists (select 1 from public.expenses);

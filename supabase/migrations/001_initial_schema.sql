-- Create profiles table
create table profiles (
  id uuid references auth.users primary key,
  is_pro boolean default false,
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz default now()
);

-- Create notes table
create table notes (
  id uuid primary key,
  user_id uuid references profiles(id) on delete cascade,
  content text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  is_deleted boolean default false
);

-- Enable RLS on profiles
alter table profiles enable row level security;

-- Users can read/update their own profile
create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- Enable RLS on notes
alter table notes enable row level security;

-- Users can CRUD their own notes
create policy "Users can view own notes"
  on notes for select
  using (auth.uid() = user_id);

create policy "Users can insert own notes"
  on notes for insert
  with check (auth.uid() = user_id);

create policy "Users can update own notes"
  on notes for update
  using (auth.uid() = user_id);

create policy "Users can delete own notes"
  on notes for delete
  using (auth.uid() = user_id);

-- Auto-create profile on signup
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$ language plpgsql security definer;

-- Trigger to create profile on user signup
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Create index for faster queries
create index idx_notes_user_id on notes(user_id);
create index idx_notes_updated_at on notes(updated_at desc);

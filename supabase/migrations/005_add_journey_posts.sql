-- Create the journey_posts table
create table public.journey_posts (
    id uuid default gen_random_uuid() primary key,
    title text not null,
    excerpt text not null,
    content text not null,
    category text not null default 'Journey',
    published_at timestamp with time zone default timezone('utc'::text, now()) not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security
alter table public.journey_posts enable row level security;

-- Allow public read access (anyone can view the posts)
create policy "Journey posts are viewable by everyone."
    on public.journey_posts for select
    using ( true );

-- Only authenticated service roles (like our Edge Function) can insert/update/delete
create policy "Service role can manage journey posts."
    on public.journey_posts for all
    using ( auth.role() = 'service_role' );

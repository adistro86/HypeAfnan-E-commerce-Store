-- Guest wishlists stay in the browser (10-day TTL, 50-item cap). Signed-in
-- wishlists live here, scoped to auth.uid(), so they survive device changes.
-- Writes go through merge_wishlist_items() so the 50-item cap is enforced in
-- the database — a client can never bypass it by calling the table directly.

create table if not exists public.wishlist_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null,
  title text not null default 'Product',
  search_code text,
  cover_image text,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index if not exists wishlist_items_user_created_idx
  on public.wishlist_items (user_id, created_at desc);

alter table public.wishlist_items enable row level security;

revoke all on public.wishlist_items from anon, authenticated;
grant select, delete on public.wishlist_items to authenticated;

drop policy if exists "wishlist_select_own" on public.wishlist_items;
create policy "wishlist_select_own"
  on public.wishlist_items for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "wishlist_delete_own" on public.wishlist_items;
create policy "wishlist_delete_own"
  on public.wishlist_items for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.merge_wishlist_items(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  insert into public.wishlist_items (user_id, product_id, title, search_code, cover_image)
  select
    v_user,
    item ->> 'id',
    coalesce(nullif(item ->> 'title', ''), 'Product'),
    nullif(item ->> 'searchCode', ''),
    nullif(item ->> 'coverImage', '')
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as item
  where nullif(item ->> 'id', '') is not null
  on conflict (user_id, product_id) do nothing;

  delete from public.wishlist_items
  where user_id = v_user
    and product_id not in (
      select product_id
      from public.wishlist_items
      where user_id = v_user
      order by created_at desc, product_id desc
      limit 50
    );
end;
$$;

revoke all on function public.merge_wishlist_items(jsonb) from public, anon;
grant execute on function public.merge_wishlist_items(jsonb) to authenticated;

-- Own short links: https://amatu-id.github.io/<code>, resolved by the portal's 404.html.
-- Apply: supabase db query --linked --project-ref ieyqxmzztoxgpvwexbkj -f shortlink.sql  (run inside deploy-portal/)
create table if not exists public.sl_links (
  code text primary key,
  url text not null,
  username text not null,
  hits bigint not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists sl_links_owner_url on public.sl_links (username, md5(url));
create index if not exists sl_links_owner_time on public.sl_links (username, created_at);
alter table public.sl_links enable row level security;
revoke all on public.sl_links from anon, authenticated;

-- Create (or reuse) the shortest free code. Codes always hold an uppercase letter or a digit,
-- because GitHub paths are case-sensitive and every portal app is a lowercase repo name.
create or replace function public.sl_create(p_token text, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  who text;
  c text;
  n int := 1;
  tries int := 0;
  chars text := 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  begin
    who := amt_sess(p_token, false);
  exception when others then
    return jsonb_build_object('error', 'Silakan masuk ke Portal AMATU dulu.');
  end;
  if p_url is null or p_url !~* '^https?://[^[:space:]]+$' or length(p_url) > 4096 then
    return jsonb_build_object('error', 'Link tidak valid.');
  end if;
  select code into c from sl_links where username = who and md5(url) = md5(p_url);
  if c is not null then return jsonb_build_object('code', c); end if;
  if (select count(*) from sl_links where username = who and created_at > now() - interval '1 day') >= 300 then
    return jsonb_build_object('error', 'Batas 300 link per hari tercapai.');
  end if;
  loop
    c := '';
    for i in 1..n loop c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
    if c ~ '[A-Z0-9]' then
      begin
        insert into sl_links(code, url, username) values (c, p_url, who);
        return jsonb_build_object('code', c);
      exception when unique_violation then null;
      end;
    end if;
    tries := tries + 1;
    if tries >= (case when n = 1 then 20 else 6 end) then n := n + 1; tries := 0; end if;
    if n > 8 then return jsonb_build_object('error', 'Coba lagi.'); end if;
  end loop;
end $$;

-- Public: the address behind a code, counts the visit.
create or replace function public.sl_get(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare u text;
begin
  update sl_links set hits = hits + 1 where code = p_code returning url into u;
  return u;
end $$;

revoke all on function public.sl_create(text, text), public.sl_get(text) from public;
grant execute on function public.sl_create(text, text), public.sl_get(text) to anon, authenticated;

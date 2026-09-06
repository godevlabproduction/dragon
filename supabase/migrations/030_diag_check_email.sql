-- DIAGNOSTIC ONLY, no schema/data change — checks whether a specific email
-- exists in auth.users / profiles.
do $$
declare
  u record;
  p record;
begin
  select id, email, created_at, email_confirmed_at
  into u
  from auth.users
  where email = 'elizabetastupar12@gmail.com';

  if u.id is null then
    raise notice 'DIAG: no auth.users row for that email';
  else
    raise notice 'DIAG: auth.users id=% email=% created_at=% confirmed_at=%',
      u.id, u.email, u.created_at, coalesce(u.email_confirmed_at::text, '<NOT CONFIRMED>');

    select id, username, full_name, is_trainer
    into p
    from public.profiles
    where id = u.id;

    if p.id is null then
      raise notice 'DIAG: no matching profiles row (orphaned auth user)';
    else
      raise notice 'DIAG: profiles id=% username=% full_name=% is_trainer=%',
        p.id, p.username, coalesce(p.full_name, '<NULL>'), p.is_trainer;
    end if;
  end if;
end $$;

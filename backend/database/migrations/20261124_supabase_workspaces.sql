create table if not exists public.workspaces (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 120),
    created_by uuid not null references auth.users(id) on delete restrict,
    created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
    workspace_id uuid not null references public.workspaces(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
    created_at timestamptz not null default now(),
    primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_idx
    on public.workspace_members (user_id, workspace_id);

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.workspace_members
        where workspace_id = target_workspace_id
          and user_id = (select auth.uid())
    );
$$;

create or replace function public.workspace_role(target_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select role
    from public.workspace_members
    where workspace_id = target_workspace_id
      and user_id = (select auth.uid())
    limit 1;
$$;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

drop policy if exists "Members can view their workspaces" on public.workspaces;
create policy "Members can view their workspaces"
    on public.workspaces for select to authenticated
    using (public.is_workspace_member(id));

drop policy if exists "Members can view workspace membership" on public.workspace_members;
create policy "Members can view workspace membership"
    on public.workspace_members for select to authenticated
    using (public.is_workspace_member(workspace_id));

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    claims jsonb;
    memberships jsonb;
begin
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', w.id,
                'name', w.name,
                'role', wm.role
            )
            order by w.created_at, w.id
        ),
        '[]'::jsonb
    )
    into memberships
    from public.workspace_members wm
    join public.workspaces w on w.id = wm.workspace_id
    where wm.user_id = (event->>'user_id')::uuid;

    claims := coalesce(event->'claims', '{}'::jsonb);
    claims := jsonb_set(claims, '{workspace_memberships}', memberships, true);

    return jsonb_build_object('claims', claims);
end;
$$;

revoke all on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant select on public.workspaces, public.workspace_members to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant select on public.workspaces, public.workspace_members to authenticated;

create or replace function public.create_personal_workspace_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    new_workspace_id uuid;
    workspace_name text;
begin
    if new.invited_at is not null then
        return new;
    end if;

    workspace_name := coalesce(
        nullif(trim(new.raw_user_meta_data->>'workspace_name'), ''),
        split_part(coalesce(new.email, 'VietBiz workspace'), '@', 1) || ' workspace'
    );

    insert into public.workspaces (name, created_by)
    values (left(workspace_name, 120), new.id)
    returning id into new_workspace_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (new_workspace_id, new.id, 'owner');

    return new;
end;
$$;

drop trigger if exists create_personal_workspace_after_signup on auth.users;
create trigger create_personal_workspace_after_signup
    after insert on auth.users
    for each row execute procedure public.create_personal_workspace_for_new_user();

with users_needing_workspace as (
    select
        u.id,
        left(
            coalesce(
                nullif(trim(u.raw_user_meta_data->>'workspace_name'), ''),
                split_part(coalesce(u.email, 'VietBiz'), '@', 1) || ' workspace'
            ),
            120
        ) as workspace_name
    from auth.users u
    where u.invited_at is null
      and not exists (
          select 1
          from public.workspace_members wm
          where wm.user_id = u.id
      )
),
created_workspaces as (
    insert into public.workspaces (name, created_by)
    select workspace_name, id
    from users_needing_workspace
    returning id, created_by
)
insert into public.workspace_members (workspace_id, user_id, role)
select id, created_by, 'owner'
from created_workspaces
on conflict (workspace_id, user_id) do nothing;

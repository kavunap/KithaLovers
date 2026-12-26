-- Stage 68 follow-up: return a structured Auth Hook rejection instead of raising a SQL exception.
-- This allows Supabase Auth to return the intended registration-disabled message to the client.
create or replace function public.kithalovers_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.platform_feature_enabled('registrations_enabled') then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'New KithaLovers registrations are temporarily disabled. Please try again later.'
      )
    );
  end if;

  if coalesce(event -> 'user' ->> 'id', '') = '' then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 400,
        'message', 'Invalid authentication event.'
      )
    );
  end if;

  return '{}'::jsonb;
end;
$function$;

revoke all on function public.kithalovers_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.kithalovers_before_user_created(jsonb) to supabase_auth_admin;

comment on function public.kithalovers_before_user_created(jsonb) is
  'Supabase Auth Before User Created hook. Returns a structured Auth Hook error when registrations are disabled.';

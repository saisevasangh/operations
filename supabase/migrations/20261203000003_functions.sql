-- Transactional business logic. Each function checks the caller's role itself because it runs
-- SECURITY DEFINER (the tables behind it deny direct writes).

create function public._require(variadic r public.app_role[]) returns void language plpgsql
set search_path = public, pg_temp
as $$ begin
  if not public.has_role(variadic r) then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

-- ───────── stock ─────────
create function public._stock_move(p_item uuid, p_kind text, p_qty numeric, p_reason text, p_note text,
                                   p_date date, p_price numeric, p_grn uuid default null) returns numeric
language plpgsql set search_path = public, pg_temp
as $$
declare cur numeric; nxt numeric; pr numeric;
begin
  if p_qty is null or p_qty <= 0 then raise exception 'qty_invalid' using errcode = 'P0001'; end if;
  select qty, price into cur, pr from public.inventory_items where id = p_item for update;   -- row lock
  if not found then raise exception 'item_not_found' using errcode = 'P0001'; end if;
  nxt := case when p_kind = 'in' then cur + p_qty else cur - p_qty end;
  if nxt < 0 then raise exception 'insufficient_stock: only % in stock', cur using errcode = 'P0001'; end if;
  update public.inventory_items set qty = nxt where id = p_item;
  insert into public.stock_movements (item_id, kind, qty, reason, unit_price, note, moved_on, grn_id)
  values (p_item, p_kind, p_qty, p_reason, coalesce(p_price, pr), nullif(trim(p_note), ''), coalesce(p_date, public.ist_today()), p_grn);
  return nxt;
end $$;

create function public.apply_stock_movement(p_item uuid, p_kind text, p_qty numeric, p_reason text default 'use',
                                            p_note text default null, p_date date default null) returns numeric
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public._require('admin','director','kitchen');
  if p_kind not in ('in','out') then raise exception 'kind_invalid' using errcode = 'P0001'; end if;
  return public._stock_move(p_item, p_kind, p_qty,
           case when p_kind = 'in' and p_reason not in ('adjust','other') then 'buy' else p_reason end,
           p_note, p_date, null);
end $$;

-- ───────── donations & receipts ─────────
create function public.record_donation(p_name text, p_phone text, p_kind public.donation_kind, p_amount numeric,
                                       p_desc text default null, p_date date default null, p_pan text default null,
                                       p_donor_kind public.donor_kind default 'individual',
                                       p_sponsor uuid default null, p_sponsor_month text default null,
                                       p_donor uuid default null)
returns table (id uuid, receipt_no text)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare d uuid := p_donor; dt date := coalesce(p_date, public.ist_today()); v_fy text; v_seq int; v_no text;
        v_prefix text; v_pan text := nullif(upper(trim(coalesce(p_pan, ''))), ''); v_id uuid;
begin
  perform public._require('admin','director','accountant');
  if p_amount is null or p_amount <= 0 then raise exception 'amount_invalid' using errcode = 'P0001'; end if;
  if dt > public.ist_today() + 1 then raise exception 'date_in_future' using errcode = 'P0001'; end if;
  if d is null then
    if public.norm_phone(p_phone) <> '' then select x.id into d from public.donors x where x.phone_digits = public.norm_phone(p_phone); end if;
    if d is null then
      if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'name_required' using errcode = 'P0001'; end if;
      insert into public.donors (name, phone, pan, kind) values (trim(p_name), nullif(trim(p_phone), ''), v_pan, p_donor_kind) returning donors.id into d;
    end if;
  end if;
  update public.donors set pan = coalesce(v_pan, pan), kind = p_donor_kind where donors.id = d;

  v_fy := public.fy_of(dt);
  insert into public.receipt_counters (fy, last_seq) values (v_fy, 1)
  on conflict (fy) do update set last_seq = receipt_counters.last_seq + 1 returning last_seq into v_seq;   -- atomic, gap-free
  select receipt_prefix into v_prefix from public.settings;
  v_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, 4, '0');

  insert into public.donations (receipt_no, fy, seq, donor_id, kind, amount, description, received_on, donor_kind, pan, sponsor_id, sponsor_month)
  values (v_no, v_fy, v_seq, d, p_kind, round(p_amount, 2), nullif(trim(p_desc), ''), dt, p_donor_kind, v_pan, p_sponsor, p_sponsor_month)
  returning donations.id into v_id;
  return query select v_id, v_no;
end $$;

create function public.void_donation(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public._require('admin','director');
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  if exists (select 1 from public.expenses where fund_donation_id = p_id and deleted_at is null) then
    raise exception 'fund_in_use: expenses are linked to this donation' using errcode = 'P0001';
  end if;
  update public.donations set voided_at = now(), void_reason = trim(p_reason), voided_by = auth.uid()
   where id = p_id and voided_at is null;
end $$;

-- ───────── purchasing ─────────
create function public.create_po(p_supplier uuid, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_po uuid; l jsonb; v_price numeric;
begin
  perform public._require('admin','director','kitchen','accountant');
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'lines_required' using errcode = 'P0001'; end if;
  insert into public.purchase_orders (supplier_id) values (p_supplier) returning id into v_po;
  for l in select * from jsonb_array_elements(p_lines) loop
    select coalesce((select price from public.supplier_prices where supplier_id = p_supplier and item_id = (l->>'item_id')::uuid),
                    (select price from public.inventory_items where id = (l->>'item_id')::uuid), 0) into v_price;
    insert into public.po_lines (po_id, item_id, qty, unit_price) values (v_po, (l->>'item_id')::uuid, (l->>'qty')::numeric, v_price);
  end loop;
  return v_po;
end $$;

-- Receive goods (full or partial): stock + goods receipt + expense in ONE transaction.
create function public.receive_po(p_po uuid, p_received_on date, p_lines jsonb, p_bill numeric default 0,
                                  p_bill_no text default null, p_fund uuid default null, p_close boolean default false,
                                  p_photo text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare po public.purchase_orders; grn uuid; l jsonb; pl public.po_lines; got numeric; q numeric; anyq boolean := false;
        sup text; all_fuel boolean; open_left boolean; dt date := coalesce(p_received_on, public.ist_today());
begin
  perform public._require('admin','director','kitchen','accountant');
  select * into po from public.purchase_orders where id = p_po for update;
  if not found or po.status <> 'sent' then raise exception 'po_not_open' using errcode = 'P0001'; end if;
  insert into public.goods_receipts (po_id, received_on, bill_no, bill_amount, bill_photo_path, fund_donation_id)
  values (p_po, dt, nullif(trim(p_bill_no), ''), coalesce(p_bill, 0), p_photo, p_fund) returning id into grn;

  for l in select * from jsonb_array_elements(p_lines) loop
    q := coalesce((l->>'qty')::numeric, 0);
    if q <= 0 then continue; end if;
    select * into pl from public.po_lines where id = (l->>'po_line_id')::uuid and po_id = p_po;
    if not found then raise exception 'line_not_in_po' using errcode = 'P0001'; end if;
    select coalesce(sum(gl.qty), 0) into got from public.goods_receipt_lines gl where gl.po_line_id = pl.id;
    if got + q > pl.qty then raise exception 'over_received: % more than ordered', (got + q - pl.qty) using errcode = 'P0001'; end if;
    insert into public.goods_receipt_lines (grn_id, po_line_id, qty) values (grn, pl.id, q);
    perform public._stock_move(pl.item_id, 'in', q, 'buy', 'PO-' || lpad(po.po_no::text, 3, '0'), dt, pl.unit_price, grn);
    anyq := true;
  end loop;
  if not anyq and not p_close then raise exception 'nothing_received' using errcode = 'P0001'; end if;

  select exists (select 1 from public.po_lines x where x.po_id = p_po
                  and x.qty > (select coalesce(sum(g.qty), 0) from public.goods_receipt_lines g where g.po_line_id = x.id)) into open_left;
  update public.purchase_orders set status = case when p_close or not open_left then 'received' else 'sent' end where id = p_po;

  if coalesce(p_bill, 0) > 0 then
    select name into sup from public.suppliers where id = po.supplier_id;
    select bool_and(i.category = 'Fuel') into all_fuel from public.po_lines x join public.inventory_items i on i.id = x.item_id where x.po_id = p_po;
    insert into public.expenses (spent_on, category, amount, vendor, description, fund_donation_id, po_id, grn_id, bill_photo_path)
    values (dt, case when coalesce(all_fuel, false) then 'Gas & fuel' else 'Food & groceries' end, p_bill, sup,
            'PO-' || lpad(po.po_no::text, 3, '0') || coalesce(' · bill ' || nullif(trim(p_bill_no), ''), ''), p_fund, p_po, grn, p_photo);
  end if;
  return grn;
end $$;

-- ───────── expenses ─────────
create function public.approve_expense(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public._require('admin','director');
  update public.expenses set approved_by = auth.uid(), approved_at = now(), approved_amount = amount
   where id = p_id and deleted_at is null;
end $$;

create function public.delete_expense(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public._require('admin','director','accountant');
  update public.expenses set deleted_at = now(), deleted_by = auth.uid(),
         description = coalesce(description, '') || ' [deleted: ' || coalesce(nullif(trim(p_reason), ''), 'no reason') || ']'
   where id = p_id and deleted_at is null;
end $$;

-- ───────── equipment ─────────
create function public.log_equipment_work(p_equipment uuid, p_kind text, p_date date, p_cost numeric,
                                          p_desc text, p_next date default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare ex uuid; eq public.equipment; lg uuid; dt date := coalesce(p_date, public.ist_today());
begin
  perform public._require('admin','director','kitchen');
  select * into eq from public.equipment where id = p_equipment for update;
  if not found then raise exception 'equipment_not_found' using errcode = 'P0001'; end if;
  if p_kind = 'service' and p_next is null then raise exception 'next_service_required' using errcode = 'P0001'; end if;
  if coalesce(p_cost, 0) > 0 then
    insert into public.expenses (spent_on, category, amount, vendor, description)
    values (dt, 'Repairs & maintenance', p_cost, eq.name, p_desc) returning id into ex;
  end if;
  insert into public.equipment_logs (equipment_id, kind, logged_on, description, cost, expense_id)
  values (p_equipment, p_kind, dt, p_desc, coalesce(p_cost, 0), ex) returning id into lg;
  if p_kind = 'service' then update public.equipment set last_service = dt, next_service = p_next where id = p_equipment; end if;
  return lg;
end $$;

-- ───────── user administration ─────────
create function public.set_user_role(p_user uuid, p_role public.app_role, p_active boolean default true) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public._require('admin');
  if p_user = auth.uid() and (p_role <> 'admin' or not p_active) then
    raise exception 'cannot_demote_self' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role, active = p_active where id = p_user;
end $$;

create function public.update_my_name(p_name text) returns void
language sql security definer set search_path = public, pg_temp
as $$ update public.profiles set full_name = left(trim(p_name), 80) where id = auth.uid() $$;

-- Real, exact "who is the caller" for the app shell.
create function public.whoami() returns table (id uuid, full_name text, role public.app_role)
language sql stable security definer set search_path = public, pg_temp
as $$ select p.id, p.full_name, p.role from public.profiles p where p.id = auth.uid() and p.active $$;

grant execute on function
  public.apply_stock_movement(uuid, text, numeric, text, text, date),
  public.record_donation(text, text, public.donation_kind, numeric, text, date, text, public.donor_kind, uuid, text, uuid),
  public.void_donation(uuid, text),
  public.create_po(uuid, jsonb),
  public.receive_po(uuid, date, jsonb, numeric, text, uuid, boolean, text),
  public.approve_expense(uuid),
  public.delete_expense(uuid, text),
  public.log_equipment_work(uuid, text, date, numeric, text, date),
  public.set_user_role(uuid, public.app_role, boolean),
  public.update_my_name(text),
  public.whoami()
to authenticated;

\set ON_ERROR_STOP on
-- helper: run a statement as a user and expect it to FAIL with a message fragment
create or replace function pg_temp.expect_fail(sql text, frag text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if sqlerrm ilike '%'||frag||'%' then return; end if;
    raise exception 'FAILED with unexpected error [%] for: %', sqlerrm, sql;
  end;
  raise exception 'EXPECTED FAILURE but succeeded: %', sql;
end $$;

insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-0000000000a1','admin@x'),('00000000-0000-0000-0000-0000000000b2','kitchen@x'),
 ('00000000-0000-0000-0000-0000000000c3','front@x'),('00000000-0000-0000-0000-0000000000d4','acct@x'),
 ('00000000-0000-0000-0000-0000000000e5','donor@x'),('00000000-0000-0000-0000-0000000000f6','vol@x');
select 'first user is admin' as t, role from public.profiles where id='00000000-0000-0000-0000-0000000000a1';
update public.profiles set role='kitchen'    where id='00000000-0000-0000-0000-0000000000b2';
update public.profiles set role='accountant' where id='00000000-0000-0000-0000-0000000000d4';
update public.profiles set role='donor' where id='00000000-0000-0000-0000-0000000000e5';
update public.profiles set role='volunteer' where id='00000000-0000-0000-0000-0000000000f6';
insert into public.inventory_items(name,unit,reorder_at,price,category) values ('Rice','kg',100,52,'Grains'),('LPG','pcs',2,1100,'Fuel');
insert into public.suppliers(name) values ('Traders');

-- ===== kitchen =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2';
select public.apply_stock_movement((select id from public.inventory_items where name='Rice'),'in',50,'buy');
do $$ begin assert (select qty from public.inventory_items where name='Rice')=50, 'stock in'; end $$;
select pg_temp.expect_fail($$select public.apply_stock_movement((select id from public.inventory_items where name='Rice'),'out',80,'use')$$,'insufficient_stock');
select pg_temp.expect_fail($$update public.inventory_items set qty=9999 where name='Rice'$$,'permission denied');
select pg_temp.expect_fail($$insert into public.stock_movements(item_id,kind,qty,reason) select id,'in',5,'buy' from public.inventory_items$$,'permission denied');
select pg_temp.expect_fail($$select count(*) from public.donations$$,'permission denied') where false;
do $$ begin assert (select count(*) from public.donations)=0, 'kitchen sees no donations'; assert (select count(*) from public.care_notes)=0; end $$;
select pg_temp.expect_fail($$select public.record_donation('A','9999999999','cash',100)$$,'forbidden');
select pg_temp.expect_fail($$select public.set_user_role('00000000-0000-0000-0000-0000000000c3','admin')$$,'forbidden');

-- PO + partial receive + over-receive
do $$ declare po uuid; ln uuid; begin
  po := public.create_po((select id from public.suppliers limit 1), jsonb_build_array(jsonb_build_object('item_id',(select id from public.inventory_items where name='Rice'),'qty',100)));
  select id into ln from public.po_lines where po_id=po;
  perform public.receive_po(po, null, jsonb_build_array(jsonb_build_object('po_line_id',ln,'qty',60)), 0);
  assert (select status from public.purchase_orders where id=po)='sent', 'partial stays open';
  assert (select qty from public.inventory_items where name='Rice')=110, 'stock 50+60';
  begin perform public.receive_po(po, null, jsonb_build_array(jsonb_build_object('po_line_id',ln,'qty',60)), 0); raise exception 'should fail'; exception when others then assert sqlerrm like 'over_received%', sqlerrm; end;
  perform public.receive_po(po, null, jsonb_build_array(jsonb_build_object('po_line_id',ln,'qty',40)), 0);
  assert (select status from public.purchase_orders where id=po)='received', 'closes when full';
end $$;
reset role;

-- ===== accountant: receipts, funds, expenses =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000d4';
do $$ declare a record; b record; c record; d uuid; begin
  select * into a from public.record_donation('Sunita Rao','+91 99890 45678','cash',25000,'meal',public.ist_today(),'abcpr1234k');
  select * into b from public.record_donation('Sunita R','99890 45678','upi',500,null,public.ist_today());
  select * into c from public.record_donation('Late','1111111111','cash',10,null,'2020-03-31'::date);
  assert a.receipt_no = 'SSS/'||public.fy_of(public.ist_today())||'/0001', a.receipt_no;
  assert b.receipt_no = 'SSS/'||public.fy_of(public.ist_today())||'/0002', b.receipt_no;
  assert c.receipt_no = 'SSS/2019-20/0001', c.receipt_no;
  assert (select count(*) from public.donors where phone_digits='9989045678')=1, 'same donor matched by phone';
  assert (select pan from public.donors where phone_digits='9989045678')='ABCPR1234K', 'pan upper-cased';
  -- fund overspend
  insert into public.expenses(category,amount,vendor,fund_donation_id) values ('Food',24000,'V',a.id);
  begin insert into public.expenses(category,amount,vendor,fund_donation_id) values ('Food',2000,'V',a.id); raise exception 'should fail';
  exception when others then assert sqlerrm like 'fund_exceeded%', sqlerrm; end;
end $$;
select pg_temp.expect_fail($$update public.donations set amount=1 where receipt_no like '%0001' $$,'permission denied');
select pg_temp.expect_fail($$delete from public.donations$$,'permission denied');
select pg_temp.expect_fail($$delete from public.expenses$$,'permission denied');
select pg_temp.expect_fail($$select public.void_donation((select id from public.donations limit 1),'oops')$$,'forbidden');
select pg_temp.expect_fail($$select public.approve_expense((select id from public.expenses limit 1))$$,'forbidden');
select pg_temp.expect_fail($$select * from public.audit_log where false; delete from public.audit_log$$,'permission denied');
reset role;

-- ===== admin: void, approve, roles =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
select pg_temp.expect_fail($$select public.void_donation((select id from public.donations where receipt_no like '%/0001' and fy=public.fy_of(public.ist_today())),'dup')$$,'fund_in_use');
select public.void_donation((select id from public.donations where receipt_no like '%0002' ),'entered twice');
select public.approve_expense((select id from public.expenses limit 1));
select public.set_user_role('00000000-0000-0000-0000-0000000000c3','frontdesk',true);
select pg_temp.expect_fail($$select public.set_user_role('00000000-0000-0000-0000-0000000000a1','kitchen')$$,'cannot_demote_self');
do $$ begin assert (select count(*) from public.audit_log where table_name='donations')>=3, 'audit captured donations'; end $$;
reset role;

-- ===== front desk: visitor management only =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000c3';
insert into public.visitors(name,purpose) values ('Guest','Meeting');
do $$ begin assert (select count(*) from public.visitors)=1, 'front desk manages visitors'; end $$;
select pg_temp.expect_fail($$insert into public.donor_bookings(name,donation_type,visit_date,slot_hour) values ('A','Meal',current_date+3,10)$$,'row-level security');
select pg_temp.expect_fail($$insert into public.beneficiaries(name) values ('Child')$$,'row-level security');
select pg_temp.expect_fail($$insert into public.volunteers(name) values ('Vol')$$,'row-level security');
select pg_temp.expect_fail($$select public.record_donation('X','9999999999','cash',100)$$,'forbidden');
do $$ begin assert (select count(*) from public.donor_bookings)=0 and (select count(*) from public.donors)=0 and (select count(*) from public.donations)=0
  and (select count(*) from public.beneficiaries)=0 and (select count(*) from public.volunteers)=0, 'front desk sees only visitors'; end $$;
do $$ begin assert (select count(*) from public.expenses)=0 and (select count(*) from public.staff)=0, 'front desk blind to money/staff'; end $$;
do $$ begin update public.settings set approval_limit=1; assert (select approval_limit from public.settings)=10000, 'frontdesk cannot change settings'; end $$;
reset role;

-- ===== donor desk: bookings + donations & donors, nothing else =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000e5';
insert into public.donor_bookings(name,donation_type,visit_date,slot_hour) values ('A','Meal',current_date+3,10);
select pg_temp.expect_fail($$insert into public.donor_bookings(name,donation_type,visit_date,slot_hour) values ('B','Meal',current_date+3,10)$$,'donor_bookings_slot_uq');
select pg_temp.expect_fail($$insert into public.donor_bookings(name,donation_type,visit_date,slot_hour) values ('B','Meal',current_date-1,10)$$,'slot_in_past');
update public.donor_bookings set status='cancelled' where name='A';
insert into public.donor_bookings(name,donation_type,visit_date,slot_hour) values ('B','Meal',current_date+3,10);   -- freed slot reusable
select id, receipt_no from public.record_donation('Meera K','98765 11111','cash',250);
do $$ begin assert (select count(*) from public.donations where donor_id in (select id from public.donors where name='Meera K'))=1, 'donor desk issued a receipt'; end $$;
select pg_temp.expect_fail($$select public.void_donation((select id from public.donations limit 1),'no')$$,'forbidden');
do $$ begin assert (select count(*) from public.donors)>=1, 'donor desk reads donors'; end $$;
do $$ begin assert (select count(*) from public.visitors)=0 and (select count(*) from public.beneficiaries)=0 and (select count(*) from public.staff)=0
  and (select count(*) from public.care_notes)=0 and (select count(*) from public.inventory_items)=0, 'donor desk blind to everything else'; end $$;
do $$ begin assert (select count(*) from public.expenses where fund_donation_id is null)=0, 'donor desk sees only donation-linked spending'; end $$;
select pg_temp.expect_fail($$insert into public.expenses(category,amount,spent_on) values ('Food',10,current_date)$$,'row-level security');
do $$ begin update public.settings set approval_limit=1; assert (select approval_limit from public.settings)=10000, 'donor cannot change settings'; end $$;
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000d4';  -- accountant still sees donations, not bookings
do $$ begin assert (select count(*) from public.donations)>=1, 'accountant reads donations'; assert (select count(*) from public.donor_bookings)=0, 'accountant has no bookings'; end $$;
reset role;

-- ===== volunteer desk: the People page only =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000f6';
insert into public.beneficiaries(name) values ('Child A');
insert into public.volunteers(name) values ('Vol A');
insert into public.volunteer_shifts(volunteer_id, shift_date, slot) select id, current_date, 'morning' from public.volunteers where name='Vol A';
do $$ begin assert (select count(*) from public.beneficiaries where name='Child A')=1 and (select count(*) from public.volunteer_shifts)>=1, 'volunteer desk manages people'; end $$;
do $$ begin assert (select count(*) from public.visitors)=0 and (select count(*) from public.donors)=0 and (select count(*) from public.donations)=0
  and (select count(*) from public.donor_bookings)=0 and (select count(*) from public.expenses)=0 and (select count(*) from public.staff)=0 and (select count(*) from public.care_notes)=0, 'volunteer desk blind to everything else'; end $$;
select pg_temp.expect_fail($$insert into public.donors(name,phone) values ('X','9000000000')$$,'row-level security');
select pg_temp.expect_fail($$insert into public.visitors(name,purpose) values ('G','M')$$,'row-level security');
do $$ begin update public.settings set approval_limit=1; assert (select approval_limit from public.settings)=10000, 'volunteer cannot change settings'; end $$;
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000c3';  -- front desk no longer reaches people
do $$ begin assert (select count(*) from public.beneficiaries)=0 and (select count(*) from public.volunteers)=0, 'front desk has no people access'; end $$;
reset role;

-- ===== meal feedback =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2';
insert into public.meal_feedback(meal,respondent,rating,comment) values ('Lunch','teacher',4,'Good'),('Lunch','student',5,null);
select pg_temp.expect_fail($$insert into public.meal_feedback(meal,respondent,rating) values ('Lunch','student',6)$$,'meal_feedback_rating_check');
select pg_temp.expect_fail($$insert into public.meal_feedback(meal,respondent,rating) values ('Lunch','parent',3)$$,'meal_feedback_respondent_check');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000d4';
do $$ begin assert (select count(*) from public.meal_feedback)=0, 'accountant cannot read feedback'; end $$;
select pg_temp.expect_fail($$insert into public.meal_feedback(meal,respondent,rating) values ('Lunch','student',3)$$,'row-level security');
reset role;
set role anon; select pg_temp.expect_fail($$select * from public.meal_feedback$$,'permission denied'); reset role;

-- ===== menu access: only an admin may change it; everyone can read it =====
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2';  -- kitchen
select pg_temp.expect_fail($$select public.save_menu_access('[{"role":"kitchen","href":"/stock"}]'::jsonb)$$,'forbidden');
select pg_temp.expect_fail($$insert into public.menu_hidden(role,href) values ('kitchen','/stock')$$,'row-level security');
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';  -- admin
select public.save_menu_access('[{"role":"kitchen","href":"/purchasing"},{"role":"accountant","href":"/reports"}]'::jsonb);
do $$ begin assert (select count(*) from public.menu_hidden)=2, 'two rules saved'; end $$;
select public.save_menu_access('[{"role":"kitchen","href":"/purchasing"}]'::jsonb);   -- replaces the whole set
do $$ begin assert (select count(*) from public.menu_hidden)=1, 'rule set replaced'; end $$;
select pg_temp.expect_fail($$insert into public.menu_hidden(role,href) values ('admin','/stock')$$,'row-level security');  -- admin can never be locked out
reset role;
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-0000000000b2';  -- kitchen can read the rules for its own sidebar
do $$ begin assert (select count(*) from public.menu_hidden where role='kitchen')=1, 'kitchen can read its rule'; end $$;
reset role;
set role anon; select pg_temp.expect_fail($$select * from public.menu_hidden$$,'permission denied'); reset role;

-- ===== anon: nothing at all =====
set role anon;
select pg_temp.expect_fail($$select * from public.visitors$$,'permission denied');
select pg_temp.expect_fail($$select * from public.settings$$,'permission denied');
reset role;
select 'ALL DATABASE TESTS PASSED' as result;

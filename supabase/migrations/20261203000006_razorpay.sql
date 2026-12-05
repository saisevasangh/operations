-- Online donations are collected through Razorpay (no UPI ID is kept).
-- Store the organisation's Razorpay Payment Page / Payment Link URL (https://rzp.io/... or pages.razorpay.com/...).
alter table public.settings add column if not exists razorpay_link text not null default '';

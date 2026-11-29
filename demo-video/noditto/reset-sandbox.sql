-- Reset the cardtrade_dev sandbox before a demo-video take. SANDBOX ONLY: every
-- statement names cardtrade_dev. Never run it against `cardtrade`.
begin;

-- Every sale between Bob (buyer) and Alice (seller), and the private deals Alice hosted.
create temp table _sales on commit drop as
  select id from cardtrade_dev.cash_sales
   where buyer_id = '22222222-2222-2222-2222-222222222222'
     and seller_id = '11111111-1111-1111-1111-111111111111';
delete from cardtrade_dev.deal_invites where host_id = '11111111-1111-1111-1111-111111111111';
delete from cardtrade_dev.messages where cash_sale_id in (select id from _sales);
delete from cardtrade_dev.charge_disputes where cash_sale_id in (select id from _sales);
delete from cardtrade_dev.cash_sales where id in (select id from _sales);

-- Alice's private-deal cards (hidden, not the seeded ones).
delete from cardtrade_dev.items
 where owner_id = '11111111-1111-1111-1111-111111111111' and hidden
   and id::text not like 'aaaaaaa%'
   and not exists (select 1 from cardtrade_dev.cash_sales c where c.item_id = items.id)
   and not exists (select 1 from cardtrade_dev.trade_items t where t.item_id = items.id);

-- Seeded listings back on the catalog. The two Charizard copies stay OFF it (hidden
-- from the grid by being reserved once staged; until then they would show twice).
update cardtrade_dev.items set status = 'AVAILABLE'
 where (id::text like 'aaaaaaa%' or id::text like 'bbbbbbb%') and status <> 'AVAILABLE';

-- Victor plays the banned scammer in the film; he starts each take banned.
update cardtrade_dev.profiles set fraud_banned_at = coalesce(fraud_banned_at, now())
 where id = (select id from cardtrade_dev.profiles where display_name = 'Victor Reyes');

-- Bell and inbox start clean for the members in the film.
update cardtrade_dev.notifications set read_at = now()
 where read_at is null
   and user_id in (select id from cardtrade_dev.profiles
                    where display_name in ('Alice Nguyen', 'Bob Carter', 'Carol Diaz', 'Dave Ellis', 'Frank Ito'));
commit;

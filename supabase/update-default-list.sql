-- Push every card to each clinic board's "VFDA Review" list by default.
update public.builders set default_list = 'VFDA Review', updated_at = now();
select unlock_order, name, default_list from public.builders order by unlock_order;

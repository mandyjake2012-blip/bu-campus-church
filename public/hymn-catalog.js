(function(root) {
  'use strict';
  const key = h => h.book && h.book !== 'SDAH' ? `${h.book}-${h.n}${h.variant||''}` : String(h.n);
  function merge(builtIn, imported) {
    const all = new Map(imported.map(h => [key(h), {...h}]));
    // Keep the existing complete, line-formatted lyrics where the SDA hymn was already included.
    for (const h of builtIn) {
      const id=key(h), source=all.get(id);
      all.set(id, {...source,...h,id,book:h.book || 'SDAH'});
    }
    return [...all.values()].sort((a,b)=>(a.book || 'SDAH').localeCompare(b.book || 'SDAH') || a.n-b.n || (a.variant||'').localeCompare(b.variant||''));
  }
  function slides(h) {
    const out=[], refrains=Array.isArray(h.refrains) ? h.refrains : [];
    h.v.forEach((text,i)=>{
      out.push([`Stanza ${i+1}`,text]);
      if (h.r) out.push(['Refrain',h.r]);
      else if (refrains.length === h.v.length) out.push([`Refrain ${i+1}`,refrains[i]]);
    });
    // Preserve distinct refrains without guessing their placement when the source gives no order.
    if (!h.r && refrains.length !== h.v.length) refrains.forEach((text,i)=>out.push([`Refrain ${i+1}`,text]));
    return out;
  }
  const api={key,merge,slides};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.HymnCatalog=api;
})(typeof window === 'undefined' ? globalThis : window);

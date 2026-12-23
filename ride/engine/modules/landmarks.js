// Loads the city's own landmark models from ride/<city>/landmarks/. Each file: export async function create(ctx, landmark) -> {update?}
export async function create(ctx) {
  const live = []; await Promise.all(ctx.landmarkSet.files.map(async f => { try { const m = await import(new URL('landmarks/' + f + '.js', ctx.base)); const r = await m.create(ctx); if (r?.update) live.push(r); } catch (e) { console.error('[landmark ' + f + ']', e); } }));
  return { update(dt) { for (const l of live) l.update(dt); } };
}

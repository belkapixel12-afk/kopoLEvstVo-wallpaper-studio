/* Standalone preparation for the per-object still-frame mode. No editor hooks. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IndividualFrames = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const transformKinds = new Set(['pulse', 'float', 'blink', 'glitch']);
  const knownDecor = new Set(['text', 'moon', 'zombie', 'file', 'model3d', 'jester', 'face', 'figure', 'syringe']);
  const validTime = t => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= 1e9;
  const moving = v => Number.isFinite(Number(v)) && Number(v) !== 0;
  const decId = id => 'decor:' + id;
  const hasFrame = (frames, id) => Object.prototype.hasOwnProperty.call(frames || {}, id) && validTime(frames[id]);

  // Returns an inventory, not a claim that external assets are ready.
  function inventory(state, media) {
    const items = [], unresolved = [];
    for (const [id, prefix] of [['left','l'],['right','r'],['pl','pl'],['pr','pr']]) {
      if (state[prefix+'Visible'] && moving(state[prefix+'Speed']) &&
          (id === 'left' || id === 'right' || (Number(state.count) > 0 && Number(state.opacity) > 0)))
        items.push({id, kind: id === 'left' || id === 'right' ? 'hand' : 'cloud'});
    }
    const seen = new Set(items.map(x => x.id));
    for (const d of state.decs || []) {
      if (!d || typeof d.id !== 'string' || !d.id || seen.has(decId(d.id))) {
        unresolved.push({id: d && d.id, reason:'invalid-or-duplicate-id'}); continue;
      }
      const id = decId(d.id); seen.add(id);
      if (!knownDecor.has(d.type)) { unresolved.push({id, reason:'unknown-decor-type'}); continue; }
      const animation = d.animation || 'none';
      if (animation !== 'none' && !transformKinds.has(animation) && !(d.type === 'text' && animation === 'type')) {
        // "type" on a non-text object does nothing in the current renderer.
        if (animation !== 'type') unresolved.push({id, reason:'unknown-animation'});
      }
      let animated = transformKinds.has(animation) || (d.type === 'text' && animation === 'type');
      if (d.type === 'zombie' && moving(d.speed)) animated = true;
      if (d.type === 'file') {
        const m = media && media.get(d.id);
        if (!m || !Array.isArray(m.frames) || !m.frames.length || !Number.isFinite(m.duration) || m.duration <= 0)
          unresolved.push({id, reason:'media-unavailable'});
        else if (m.frames.length > 1 && moving(d.speed)) animated = true;
      }
      // model3d is a static raster; only its 2D transform may animate.
      if (animated) items.push({id, kind:'decor'});
    }
    return {items, unresolved};
  }
  function setFrame(frames, inventoryResult, id, time) {
    if (!inventoryResult.items.some(x => x.id === id)) throw new RangeError('Unknown or inactive object');
    if (!validTime(time)) throw new RangeError('Time must be finite, nonnegative and at most 1e9 ms');
    return Object.assign(Object.create(null), frames || {}, {[id]: time});
  }
  function timeFor(frames, id, fallback) { return hasFrame(frames, id) ? frames[id] : fallback; }
  function missing(result, frames) { return result.items.filter(x => !hasFrame(frames, x.id)); }
  function ready(result, frames) { return !result.unresolved.length && !missing(result, frames).length; }

  // Bounds are host-supplied, in overlay canvas pixels: centre, width, height, radians.
  function usable(b) { return b && [b.x,b.y,b.w,b.h,b.angle || 0].every(Number.isFinite) && b.w > 0 && b.h > 0; }
  function drawMarkers(ctx, result, frames, getBounds) {
    ctx.save(); ctx.strokeStyle = '#e00000'; ctx.lineWidth = 3;
    for (const item of missing(result, frames)) {
      const b = getBounds(item.id); if (!usable(b)) continue;
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(b.angle || 0); ctx.strokeRect(-b.w/2,-b.h/2,b.w,b.h); ctx.restore();
    }
    ctx.restore();
  }
  function hitObject(result, getBounds, x, y) {
    for (const item of result.items.slice().reverse()) {
      const b = getBounds(item.id); if (!usable(b)) continue;
      const dx=x-b.x, dy=y-b.y, a=-(b.angle || 0), c=Math.cos(a), s=Math.sin(a);
      if (Math.abs(dx*c-dy*s)<=b.w/2 && Math.abs(dx*s+dy*c)<=b.h/2) return item.id;
    }
    return null;
  }
  function hitMarker(result, frames, getBounds, x, y) {
    return hitObject({items: missing(result, frames)}, getBounds, x, y);
  }
  // Opt-in pointer handler; the host controls canvas stacking, drag arbitration and keyboard access.
  function attachOverlay(canvas, getResult, getFrames, getBounds, onChoose) {
    let start = null;
    function down(e) { if (e.isPrimary && e.button === 0) start = {id:e.pointerId,x:e.clientX,y:e.clientY}; }
    function cancel() { start = null; }
    function up(e) {
      if (!start || e.pointerId !== start.id) return;
      const distance = Math.hypot(e.clientX-start.x,e.clientY-start.y); start=null;
      if (distance > 6) return;
      const r=canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
      const id=hitObject(getResult(),getBounds,(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height);
      if (id) onChoose(id);
    }
    canvas.addEventListener('pointerdown',down); canvas.addEventListener('pointerup',up); canvas.addEventListener('pointercancel',cancel);
    return () => { canvas.removeEventListener('pointerdown',down); canvas.removeEventListener('pointerup',up); canvas.removeEventListener('pointercancel',cancel); };
  }
  return Object.freeze({inventory,setFrame,timeFor,missing,ready,drawMarkers,hitMarker,hitObject,attachOverlay});
});

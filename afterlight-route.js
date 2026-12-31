'use strict';

// Composition IDs stay local to an art kit. Only the route repeats. The spline,
// scatter streams and render origin always use the unwrapped section number.
const AfterlightRoute = (() => {
  const L = AfterlightWorld.length;
  const holo = 14, wastes = 32, green = ReclaimedDistrict.firstSection;
  const ice = Whiteout.first, dunes = 126, cycle = 160;
  // Representative positions on the continuous route used by the district browser.
  const starts = Object.freeze({
    midnight: 1960, holographic: (holo-1)*L, salvage: 23020,
    reclaimed: 37240, whiteout: 51220, amber: 64970
  });
  const wrap = i => ((i % cycle) + cycle) % cycle;
  function site(id) {
    const i = wrap(id);
    if (i < holo) return { name:'midnight', section:19+i };
    if (i < wastes) return { name:'holographic', section:i-holo };
    if (i < green) return { name:'salvage', section:i-wastes };
    if (i < ice) return { name:'reclaimed', section:i };
    if (i < dunes) return { name:'whiteout', section:i };
    return { name:'amber', section:i-dunes+AmberExpanse.firstSection };
  }
  // Label the approach as Holographic while retaining the original framing towers.
  function region(distance) {
    const id=Math.floor(distance/L);
    return wrap(id)===holo-1 ? 'holographic' : site(id).name;
  }
  function ramp(t) {
    t = Math.max(0,Math.min(1,t));
    return t*t*(3-2*t);
  }
  function climate(world,air,locked) {
    const base = world.distance-world.offset;
    const local = wrap(Math.round(base/L))*L;
    const d = local+world.offset;
    const lock = locked?.climate(world.distance);
    // Signed distances to the transition planes in rebased render space.
    const clip = x => Math.max(-5000,Math.min(5000,x));
    const past = (start,active) => locked ? (active?5000:-5000) : clip(local-start);
    const desertBase = local<5000 ? local+cycle*L : local;
    air.frostFront.value=past(ice*L,locked?.whiteout);
    air.thaw.value=locked?12000:Math.min(12000,Math.max(-5000,dunes*L-local));
    air.reclaimFront.value=past(green*L-960,locked?.reclaimed||locked?.whiteout);
    air.dustFront.value=locked?past(0,locked.amber):clip(desertBase-dunes*L+360);
    air.dustExit.value=locked?5000:clip(cycle*L-desertBase);
    const thaw = ramp((d-dunes*L+720)/1440);
    air.winter.value=locked?Number(!!locked.whiteout):ramp((d-ice*L+1440)/1440)*(1-thaw);
    air.reclaimed.value=locked?Number(!!(locked.whiteout||locked.reclaimed)):ramp((d-green*L+960)/960)*(1-thaw);
    air.dust.value=locked?Number(!!lock.dust):thaw*ramp((cycle*L-d)/1440);
    air.salvage.value=locked?Number(!!locked.salvage):
      ramp((d-wastes*L+720)/1440)*(1-ramp((d-green*L+960)/960));
    const h = lock ?? holographicClimate(Math.max(0,d-holo*L));
    air.district.value=h.strength*(locked?1:ramp((d-holo*L+960)/960)*(1-air.salvage.value));
    air.districtHue.value=h.hue;
    return locked?ice*L:base-local+ice*L;
  }
  return {site,region,climate,cycle,wastes,green,ice,dunes,ramp,starts};
})();

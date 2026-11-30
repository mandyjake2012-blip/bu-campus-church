/* Original procedural artwork for BU Campus Church. Three.js is vendored separately. */
const fallbackAngel = `<svg viewBox="0 0 180 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="angel-face"><stop stop-color="#fff0dc"/><stop offset="1" stop-color="#eac29e"/></radialGradient><linearGradient id="angel-robe" x2="1" y2="1"><stop stop-color="#fffdf5"/><stop offset="1" stop-color="#dce5ee"/></linearGradient></defs><ellipse cx="90" cy="177" rx="40" ry="7" fill="#183b68" opacity=".06"/><path d="M69 108C22 57 13 90 25 116c8 18 27 24 47 24M111 108c47-51 56-18 44 8-8 18-27 24-47 24" fill="#f2f7fc" stroke="#d8e4ef" stroke-width="2"/><path d="M72 109h36l22 56c-24 11-56 11-80 0z" fill="url(#angel-robe)"/><ellipse cx="90" cy="32" rx="29" ry="7" fill="none" stroke="#dfb85f" stroke-width="5"/><circle cx="90" cy="79" r="37" fill="url(#angel-face)"/><path d="M55 74c-6-34 45-49 66-18l5 18c-19-4-31-15-34-24-5 16-20 24-37 24" fill="#cfa25b"/><ellipse cx="77" cy="82" rx="3" ry="4" fill="#243b50"/><ellipse cx="103" cy="82" rx="3" ry="4" fill="#243b50"/><path d="M83 96q7 7 14 0" fill="none" stroke="#9b6159" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="67" cy="94" rx="6" ry="3" fill="#e6a39a" opacity=".55"/><ellipse cx="113" cy="94" rx="6" ry="3" fill="#e6a39a" opacity=".55"/><ellipse cx="60" cy="130" rx="9" ry="12" fill="url(#angel-face)"/><ellipse cx="122" cy="111" rx="8" ry="12" fill="url(#angel-face)"/></svg>`;

/** Mount a small, true 3D angel. Await the returned disposal callback. */
export async function mountAngel(container, options = {}) {
  if (!container) return () => {};
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = options.reducedMotion ?? media.matches;
  let disposed = false, contextLost = false, raf = 0, renderer, scene, observer, canvas;
  const resources = new Set();
  const showFallback = () => {
    if (!disposed && container.isConnected) container.innerHTML = fallbackAngel;
  };
  container.classList.add('angel-scene');
  container.setAttribute('aria-hidden', 'true');
  showFallback();
  let T;
  try { T = await import('./vendor/three.module.min.js'); } catch { return () => { disposed = true; container.replaceChildren(); }; }
  if (!container.isConnected) return () => {};
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    observer?.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    media.removeEventListener('change', onMotion);
    canvas?.removeEventListener('webglcontextlost', onContextLost);
    for (const resource of resources) resource.dispose();
    renderer?.dispose();
    canvas?.remove();
    container.replaceChildren();
  };
  let paint = () => {};
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !disposed && !contextLost) paint(performance.now());
  };
  const onMotion = e => {
    if (options.reducedMotion === undefined) reduced = e.matches;
    onVisibility();
  };
  const onContextLost = e => {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(raf);
    showFallback();
  };
  try {
    scene = new T.Scene();
    const camera = new T.PerspectiveCamera(32, 1, 0.1, 20);
    camera.position.set(0, 1.35, 6.1);
    camera.lookAt(0, 1.27, 0);
    renderer = new T.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0xffffff, 0);
    renderer.outputColorSpace = T.SRGBColorSpace;
    canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden','true');
    canvas.setAttribute('role','presentation');
    container.replaceChildren(canvas);
    scene.add(new T.HemisphereLight(0xffffff, 0xb8c6d8, 2.4));
    const key = new T.DirectionalLight(0xfff4dd, 3.0);
    key.position.set(-3, 5, 6);scene.add(key);
    const fill = new T.DirectionalLight(0xc9e3ff, 1.4);
    fill.position.set(3, 1, 2);scene.add(fill);
    const root = new T.Group();scene.add(root);
    const material = (color, extra = {}) => {
      const m = new T.MeshStandardMaterial({color, roughness:.68, metalness:0, ...extra});resources.add(m);return m;
    };
    const skin=material(0xf0c9a7), ivory=material(0xfff9e8), wingMat=material(0xf8fbff), hair=material(0xcfa45e),
      eyeMat=material(0x233b52), cheekMat=material(0xe5a49b), gold=material(0xe2ba61,{metalness:.45,roughness:.35}), mouthMat=material(0xa16b60);
    const sphere = new T.SphereGeometry(1,24,16);resources.add(sphere);
    function ellipsoid(parent,mat,x,y,z,sx,sy,sz) {
      const mesh = new T.Mesh(sphere,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
    }
    const wings=[];
    for(const side of [-1,1]) {
      const wing=new T.Group();wing.position.set(side*.35,1.0,-.18);root.add(wing);wings.push(wing);
      for(let i=0;i<6;i++) {
        const feather=ellipsoid(wing,wingMat,side*(.18+i*.105),.05+i*.08,0,.19,.46-i*.025,.09);
        feather.rotation.z=side*(-.22-i*.12);
      }
      ellipsoid(wing,wingMat,side*.25,.03,.05,.29,.27,.12);
    }
    const robeGeometry=new T.ConeGeometry(.49,1.05,32,1);resources.add(robeGeometry);
    const robe=new T.Mesh(robeGeometry,ivory);robe.position.set(0,.74,0);root.add(robe);
    ellipsoid(root,ivory,0,.24,0,.49,.10,.32);
    ellipsoid(root,gold,0,1.13,.08,.13,.055,.08);
    ellipsoid(root,skin,-.21,.15,.05,.14,.10,.20);
    ellipsoid(root,skin,.21,.15,.05,.14,.10,.20);
    const head=new T.Group();head.position.set(0,1.64,.05);root.add(head);
    ellipsoid(head,skin,0,0,0,.53,.55,.47);
    // A cap and rounded curls keep the face open and readable at small sizes.
    ellipsoid(head,hair,0,.30,-.04,.54,.32,.44);
    for(let i=0;i<7;i++) {
      const angle=Math.PI*.13+i*Math.PI*.12;
      ellipsoid(head,hair,Math.cos(angle)*.43,Math.sin(angle)*.34+.08,.19,.14,.14,.12);
    }
    const eyes=[];
    for(const side of [-1,1]) {
      eyes.push(ellipsoid(head,eyeMat,side*.185,-.025,.443,.035,.049,.025));
      ellipsoid(head,cheekMat,side*.325,-.14,.373,.065,.03,.018);
      ellipsoid(head,wingMat,side*.18-.008,-.006,.466,.009,.011,.009);
    }
    ellipsoid(head,skin,0,-.10,.47,.045,.047,.055);
    const smileCurve=new T.CatmullRomCurve3([new T.Vector3(-.105,-.20,.433),new T.Vector3(0,-.245,.462),new T.Vector3(.105,-.20,.433)]);
    const smileGeometry=new T.TubeGeometry(smileCurve,16,.012,6,false);resources.add(smileGeometry);
    head.add(new T.Mesh(smileGeometry,mouthMat));
    const haloGeometry=new T.TorusGeometry(.34,.031,10,48);resources.add(haloGeometry);
    const halo=new T.Mesh(haloGeometry,gold);halo.position.set(0,2.40,.02);halo.rotation.x=Math.PI/2-.10;root.add(halo);
    const leftArm=new T.Group();leftArm.position.set(-.33,1.01,.02);root.add(leftArm);
    ellipsoid(leftArm,ivory,-.07,-.13,0,.15,.23,.14);ellipsoid(leftArm,skin,-.10,-.32,.04,.11,.12,.10);
    const wave=new T.Group();wave.position.set(.35,1.04,.02);wave.rotation.z=-.65;root.add(wave);
    ellipsoid(wave,ivory,.05,.02,0,.14,.21,.14);ellipsoid(wave,skin,.08,.25,.03,.11,.14,.10);
    const resize = () => {
      if (disposed || contextLost) return;
      const width=Math.max(100,container.clientWidth||170),height=Math.max(120,container.clientHeight||185);
      renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    observer=new ResizeObserver(resize);observer.observe(container);resize();
    let start;
    paint = timestamp => {
      if(disposed||contextLost||document.hidden) return;
      start ??= timestamp;
      const t=reduced?0:(timestamp-start)/1000;
      root.position.y=Math.sin(t*1.8)*.035;
      root.rotation.y=Math.sin(t*.65)*.08;
      head.rotation.z=Math.sin(t*.8)*.025;
      wings[0].rotation.z=-Math.sin(t*2.1)*.065;wings[1].rotation.z=Math.sin(t*2.1)*.065;
      wave.rotation.z=-.65+Math.sin(t*2.6)*.14;
      const blink=reduced?1:(t%5.7>5.48?Math.max(.12,Math.abs((t%5.7)-5.59)/.11):1);
      eyes.forEach(eye=>eye.scale.y=.049*blink);
      renderer.render(scene,camera);
      if(!reduced)raf=requestAnimationFrame(paint);
    };
    document.addEventListener('visibilitychange',onVisibility);
    media.addEventListener('change',onMotion);
    canvas.addEventListener('webglcontextlost',onContextLost);
    paint(performance.now());
  } catch {
    cancelAnimationFrame(raf);observer?.disconnect();renderer?.dispose();for(const r of resources)r.dispose();
    showFallback();
  }
  return cleanup;
}

export function sabbathWalkerMarkup() {
  return '<img class="sabbath-walker" src="sabbath-walker.svg" alt="" width="320" height="100" decoding="async">';
}

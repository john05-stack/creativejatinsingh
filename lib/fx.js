/* =========================================================
   Cinematic look for the 3D stage (Three.js r128)
   ---------------------------------------------------------
   Every device : HDRI sky + lighting, soft shadows (PCSS), wet asphalt road, carbon weave, leather grain,
                  baked ambient occlusion, headlight beam, dust / smoke / sparks, colour grade
   Desktop only : planar reflection on the wet road, motion blur while the throttle is held
   Test it with ?fx=high or ?fx=low at the end of the address.
   The numbers you are most likely to want are in LOOK.
   ========================================================= */
(function () {
  if (!window.THREE) return;
  const THREE = window.THREE;

  const LOOK = {
    backdrop: 'aurora', // what stands behind the bike: 'city' = night skyline, 'aurora' = northern lights and stars, 'gates' = neon gates you ride through, 'none' = plain
    aurora: .22,       // how strong the aurora colours are (0 = off, 1 = bright)
    starSpeed: 1,      // how fast the stars drift past (0 = still, 2 = twice as fast)
    mist: 1,           // blue haze on the horizon that the road and the mountains fade into (.5 = darker, 1.5 = brighter)
    hillSpeed: 1,      // how fast the mountains slide past (0 = still)
    hills: 1,          // mountains on the horizon (0 = none, 1 = normal, 1.5 = taller)
    auroraRush: 26,    // how much faster the aurora streams past while the throttle is held (1 = no change)
    sky: 1.6,          // brightness of the glow on the horizon (0 = black background)
    fill: .26,         // soft light from the camera side, opens up the dark parts (0 = off)
    bright: 1.32,      // brightness of the bike and rider only (the road stays as it is)
    texture: .2,       // surface detail on the bike and rider: leather grain, paint flakes, smudges (0 = smooth, 1 = strong)
    shade: .45,        // how dark the gaps and folds get (0 = none, 1 = strong)
    contrast: .08,     // colour grade: contrast (0 = off)
    saturation: 1.1,  // colour grade: colour strength
    wet: 1,            // how wet the road is (0 = dry)
    reflection: 1,     // strength of the bike's reflection in the road (desktop)
    beam: .8,          // headlight beam
    blur: .55,          // motion blur on throttle (desktop)
    shadowSoft: .11    // size of the light: bigger = softer shadows
  };
  const DIR = 'img/fx/', LOOP = 24;   // LOOP must match the timeline loop in index.html
  const f = n => Number(n).toFixed(4);

  /* ---------- colour grade: added to the last step of every material, so phones get it for free ---------- */
  const C = THREE.ShaderChunk;
  C.encodings_pars_fragment += `
vec3 fxGrade( vec3 c ) {
  c = clamp( c, 0., 1. );
  c = mix( c, c * c * ( 3. - 2. * c ), ${f(LOOK.contrast)} );
  float l = dot( c, vec3( .2126, .7152, .0722 ) );
  c = mix( vec3( l ), c, ${f(LOOK.saturation)} );
  return clamp( c * mix( vec3( .96, .995, 1.05 ), vec3( 1.025, 1.0, .975 ), smoothstep( .05, .8, l ) ), 0., 1. );   // cool shadows, warm highlights
}`;
  // only when the output is the screen (sRGB), never while the lighting itself is being prepared
  C.encodings_fragment += `
{ vec4 fxT = linearToOutputTexel( vec4( .5, .5, .5, 1. ) ); if ( abs( fxT.r - .7354 ) < .004 ) gl_FragColor.rgb = fxGrade( gl_FragColor.rgb ); }`;

  /* ---------- soft shadows: sharp where things touch, softer with distance (PCSS) ---------- */
  const small = innerWidth < 1000, NB = small ? 6 : 10, NS = small ? 10 : 18;
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment
    .replace('float getShadow(', `
	float fxSoft( sampler2D sm, vec3 c ) {
		float j = 6.2832 * fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), n = 0., z = 0.;
		for ( int i = 0; i < ${NB}; i ++ ) {
			float r = sqrt( ( float( i ) + .5 ) / ${NB}. ) * .022, a = float( i ) * 2.39996 + j;
			float d = unpackRGBAToDepth( texture2D( sm, c.xy + vec2( cos( a ), sin( a ) ) * r ) );
			if ( d < c.z - r * .24 ) { z += d; n += 1.; }
		}
		if ( n < .5 ) return 1.;
		float pen = clamp( ( c.z - z / n ) * 13. * ${f(LOOK.shadowSoft)} / 4.8 * 2., .0011, .03 ), s = 0.;
		for ( int i = 0; i < ${NS}; i ++ ) {
			float r = sqrt( ( float( i ) + .5 ) / ${NS}. ) * pen, a = float( i ) * 2.39996 + j;
			s += step( c.z - r * .24, unpackRGBAToDepth( texture2D( sm, c.xy + vec2( cos( a ), sin( a ) ) * r ) ) );
		}
		return s / ${NS}.;
	}
	float getShadow(`)
    .replace('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
			shadow = fxSoft( shadowMap, shadowCoord.xyz );
		#elif defined( FX_NEVER )`);

  /* ---------- shared shader code ---------- */
  const SKY = `
uniform sampler2D tSky; uniform float uSkyA;
vec3 fxSky( vec3 d ) {   // dim dawn sky: glow on the horizon, near black overhead so the text stays readable
  float y = max( d.y, 0. );
  vec2 uv = vec2( ( atan( d.z, d.x ) - uSkyA ) / 6.28318 + .5, asin( clamp( y + .035, 0., 1. ) ) / 3.14159 + .5 );
  vec3 c = texture2D( tSky, uv ).rgb; c = c * c * c * 12.;
  c = c / ( 1. + c * .16 ) * vec3( .5, .82, 1.45 );
  return vec3( .0027, .0027, .0033 ) + c * .0085 * ${f(LOOK.sky)} * exp( - y * 5.5 );
}`;
  // backdrops drawn on the sky itself: x = city, y = aurora. Angles are in degrees
    const BACK = `
#define MIST vec3( ${f(.0185 * LOOK.mist)}, ${f(.0325 * LOOK.mist)}, ${f(.0700 * LOOK.mist)} )
uniform sampler2D tNoise; uniform float uTime; uniform vec2 uBack; uniform float uBase, uSkyT, uTrail; uniform vec4 uFlow, uAxis; uniform vec4 uMet[2]; uniform vec2 uMetP;
#if __VERSION__ >= 300
#define FXT( u ) textureLod( tNoise, u, 0. )   // fixed detail level: no seam where the compass wraps round
#else
#define FXT( u ) texture2D( tNoise, u )
#endif
float h1( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float stars( vec2 g, float den, float wrap ) { vec2 i = floor( g ), q = fract( g ) - .5; i.x = mod( i.x, wrap ); float k = h2( i ); vec2 o = ( vec2( h2( i + 3.1 ), h2( i + 7.7 ) ) - .5 ) * .6;
  o.x *= 1. - uTrail; q -= o; q.x /= 1. + uTrail * 2.6; q.y *= 1. + uTrail * .7;
  float b = fract( k * 91.7 ), d = length( q );   // b: how bright this star is
  float core = smoothstep( .085, .0, d ) * 1.4 + exp( - d * 34. ) * .2;   // pin-sharp point with a faint halo
  float sp = ( smoothstep( .03, .0, abs( q.x ) ) + smoothstep( .03, .0, abs( q.y ) ) ) * smoothstep( .3, .0, d ) * step( .82, b ) * .5;   // the brightest ones get a soft four-point glint
  float tw = .62 + .38 * sin( uTime * ( 1.1 + k * 3.2 ) + k * 50. );
  return step( 1. - den, k ) * ( core + sp ) * ( .55 + .7 * b * b ) * tw; }
float meteor( vec2 g, vec4 m, float p ) {
  if ( p < 0. ) return 0.; vec2 q = vec2( mod( g.x - m.x + 180., 360. ) - 180., g.y - m.y ), d = normalize( m.zw ); float L = length( m.zw );
  float head = L * p * 1.25, x = dot( q, d ) - head, y = abs( dot( q, vec2( - d.y, d.x ) ) ), tail = clamp( 1. + x / ( L * .55 ), 0., 1. ) * step( x, .05 );
  float w = .035 + .06 * tail; return ( exp( - y * y / ( w * w ) ) * tail * tail * 1.1 + exp( - dot( vec2( x, y ), vec2( x, y ) ) * 42. ) * .75 ) * smoothstep( 0., .12, p ) * smoothstep( 1., .62, p );
}
float rg( float x, float y ) { return 1. - abs( 2. * FXT( vec2( x, y ) ).r - 1. ); }   // folds the noise into sharp crests
float ridge( float m, float y ) { return .52 * rg( m / 120., y ) + .28 * rg( m / 40., y + .29 ) + .14 * rg( m / 15., y + .53 ) + .06 * rg( m / 6., y + .71 ); }
float rush( float a, float e ) {
  vec2 v = vec2( mod( a - 90. * uAxis.y + 180., 360. ) - 180., max( e, .02 ) ); float l = log( max( length( v ), .25 ) ), t = atan( v.y, v.x );
  return stars( vec2( l * 13. + uAxis.z, t * 12.7 ), .10, 512. ) * .4 + stars( vec2( l * 22. + uAxis.z * 1.3, t * 22.3 + 60. ), .07, 512. ) * .2;
}
vec3 fxBack( vec3 n, inout vec3 base ) {
  float a = degrees( atan( n.z, n.x ) ), e = degrees( asin( n.y ) ) + uBase; vec3 c = vec3( 0. ); bool hills = uBack.x < .5;
  if ( e < 0. ) { if ( hills ) base = MIST; return c; }
  if ( uBack.x > 0. ) {   // night city: three rows of towers, nearer rows darker, with lit windows
    c += vec3( .5, .62, .9 ) * stars( vec2( a + uFlow.x, e ) * 1.7, .05, 612. ) * .16 * smoothstep( 7., 13., e );
    c += vec3( .013, .022, .056 ) * exp( - e * .13 );   // light haze over the city
    for ( int L = 0; L < 3; L ++ ) { float l = float( L ), N = 171. - l * 45., w = 360. / N, x = ( a + 180. ) / w, id = floor( x ), f = fract( x ) - .5, r = h1( id + l * 91. );
      float big = step( .72, h1( id * 1.7 + l * 13. ) ), top = ( 2.8 + r * 4.6 + big * 4.4 ) * ( 1.2 - l * .32 ), hw = .30 + .19 * h1( id + 5. + l );
      hw *= e > top * .74 ? .62 + .38 * h1( id + 9. ) : 1.;   // stepped roofs
      float in_ = smoothstep( .035, -.035, abs( f ) - hw ) * smoothstep( .10, -.10, e - top ), mast = big * smoothstep( .022, .008, abs( f ) ) * step( e, top + 1.1 ) * step( top, e );
      vec3 wall = vec3( .0075, .0115, .025 ) * ( 1.5 - l * .45 ) + vec3( .016, .026, .060 ) * exp( - e * .42 );
      vec2 g = vec2( f * w / .20, e / .30 ), wi = floor( g ), wq = abs( fract( g ) - .5 ); float k = h2( wi + id * 7.1 + l * 31. ), on = step( .80 - .22 * h1( id + 2. ), k ) * smoothstep( .52, .06, wq.x ) * smoothstep( .52, .06, wq.y ) * step( e, top - .25 ) * step( .5, e );
      vec3 lamp = mix( vec3( 1., .72, .42 ), vec3( .45, .68, 1. ), step( .52, h1( id * 3.3 + l ) ) ) * ( .03 + .34 * pow( fract( k * 57. ), 2.5 ) ) * ( .75 + l * .2 );
      float red = big * smoothstep( .24, .02, length( vec2( f * w, e - top - 1.1 ) ) ) * ( .5 + .5 * sin( uTime * 2.4 + id ) );
      vec3 b = wall + lamp * on * smoothstep( .3, 1.2, e ); float m = max( in_, mast ) * uBack.x;
      base = mix( base, vec3( 0. ), m ); c = mix( c, b, max( in_, mast ) ) + vec3( .8, .05, .03 ) * red * .8; }
    c = mix( vec3( 0. ), c, smoothstep( 0., .9, e ) * .85 + .15 ) * uBack.x;
  }
  c += vec3( .72, .86, 1. ) * ( meteor( vec2( a, e - uBase ), uMet[0], uMetP.x ) + meteor( vec2( a, e - uBase ), uMet[1], uMetP.y ) ) * .95;
  if ( uBack.y > 0. ) {   // aurora curtains and stars
    vec3 au = vec3( 0. );
    for ( int L = 0; L < 3; L ++ ) { float l = float( L ), wv = FXT( vec2( a / 180. + uSkyT * .004 * ( 1. + l ), l * .37 + uSkyT * .002 ) ).r, y0 = 3.2 + l * 2.2 + wv * 7.;
      float ray = FXT( vec2( a / 22.5 + uSkyT * .032 * ( 1. + l ) + wv * .35 + l * .2, .1 + l * .3 + uSkyT * .002 ) ).r, y = e - y0, s = smoothstep( -.7, .5, y ) * exp( - max( y, 0. ) * ( .13 + .04 * l ) );
      // real aurora colours by height: pink lower edge, a thin green band, teal, a wide blue body, violet, red crown. The heights drift, so each part of the sky has its own mix
      float hy = y + ( FXT( vec2( a / 120. + uSkyT * .004, .73 + l * .21 ) ).r - .5 ) * 9. + l * .8;
      vec3 hue = mix( vec3( 1., .20, .52 ), vec3( .03, .42, .26 ), smoothstep( -3.8, -2.2, hy ) ); hue = mix( hue, vec3( .03, .40, .88 ), smoothstep( -1.6, .4, hy ) );
      hue = mix( hue, vec3( .07, .36, 1.45 ), smoothstep( .4, 2.2, hy ) ); hue = mix( hue, vec3( .44, .14, 1.1 ), smoothstep( 6., 8.6, hy ) ); hue = mix( hue, vec3( .85, .09, .28 ), smoothstep( 9., 12.5, hy ) );
      au += hue * s * ( .42 + .85 * ray * ray ) * ( .5 + .8 * wv ) * ( 1. + .07 * max( y, 0. ) ); }
    c += ( au * .17 * ${f(LOOK.aurora)} + vec3( .75, .85, 1. ) * ( ( uAxis.x < 1. ? stars( vec2( a + uFlow.x, e ) * 1.5, .10, 540. ) * .4 + stars( vec2( a + uFlow.y, e ) * 2.6 + vec2( 0., 9. ), .07, 936. ) * .2 : 0. ) * ( 1. - uAxis.x ) + ( uAxis.x > 0. ? rush( a, e ) * uAxis.x : 0. ) ) * smoothstep( 1., 5., e ) ) * uBack.y;
  }
  if ( hills ) {   // three ridges, each paler with distance, all rising out of the same haze the road fades into: no line anywhere
    c += vec3( .022, .044, .104 ) * ${f(.35 + .65 * LOOK.mist)} * exp( - e * .15 );   // dusk glow behind the peaks
    float ax = 90. * uAxis.y, ar = ax + ( mod( a - ax + 180., 360. ) - 180. ) * ( 1. + uAxis.w ), m = ar + uFlow.z, m2 = ar + uFlow.w, H = ${f(LOOK.hills)} * ( 1. - uAxis.w * .9 );
    float r1 = ( 1.3 + 6.4 * pow( ridge( m, .12 ), 1.5 ) ) * H, r2 = ( .7 + 4.6 * pow( ridge( m * .5 + m2 * .5 + 60., .37 ), 1.7 ) ) * H, r3 = ( .2 + 2.5 * pow( ridge( m2 + 140., .81 ), 1.6 ) ) * H;
    c = mix( c, mix( vec3( .0060, .0125, .0340 ), MIST, .16 + .84 * exp( - e * e * .05 - e * .30 ) ), smoothstep( .035, -.035, e - r1 ) );
    c = mix( c, mix( vec3( .0034, .0072, .0200 ), MIST, .08 + .92 * exp( - e * e * .10 - e * .42 ) ), smoothstep( .035, -.035, e - r2 ) );
    c = mix( c, mix( vec3( .0015, .0034, .0095 ), MIST, .05 + .95 * exp( - e * e * .5 - e * .42 ) ), smoothstep( .035, -.035, e - r3 ) );
    base *= 1. - smoothstep( .035, -.035, e - max( r1, max( r2, r3 ) ) );
    // a few far villages: small groups of lights at different heights, not a string along the road
    vec2 g = vec2( m2 * 4., 0. ), i = vec2( mod( floor( g.x ), 1440. ), 7. ); float k = h2( i ), town = smoothstep( .66, .80, FXT( vec2( m2 / 24., .47 ) ).r );
    vec2 q = vec2( fract( g.x ) - .5 - ( h2( i + 5. ) - .5 ) * .4, ( e - .22 - h2( i + 9. ) * .62 ) * 4. );
    c += mix( vec3( 1., .70, .40 ), vec3( .60, .78, 1. ), step( .74, h2( i + 2. ) ) ) * step( .45, k ) * town * exp( - dot( q, q ) * 130. ) * ( .18 + .5 * fract( k * 37. ) );
  }
  return c;
}`;
  const ROAD = `
uniform sampler2D tRoad, tNoise; uniform float uScroll;
struct FxRoad { vec3 a; vec2 n; float wet; float dirt; };
FxRoad fxRoad( vec3 p ) {   // p = world position. Two asphalt layers mixed by noise, so no repeat is visible
  vec2 q = vec2( p.x, p.z - uScroll );
  float n0 = texture2D( tNoise, q / 12. ).r, n1 = texture2D( tNoise, q / 4. + .31 ).r, n2 = texture2D( tNoise, q / 3. + .13 ).g;
  vec3 a = texture2D( tRoad, q / .8 ).rgb, b = texture2D( tRoad, q.yx / 1.2 + .37 ).rgb;
  float k = smoothstep( .38, .62, n1 ), h = mix( a.b, b.b, k );
  FxRoad r;
  r.n = mix( vec2( a.r, 1. - a.g ), vec2( 1. - b.g, b.r ), k ) * 2. - 1.;
  r.wet = clamp( smoothstep( .5, .74, n0 * .65 + n1 * .35 + .16 * smoothstep( 1.15, .5, abs( p.x ) ) ) * 1.2 - h * .28, 0., 1. ) * ${f(LOOK.wet)};
  r.dirt = n2;
  r.a = vec3( .95, .98, 1.06 ) * mix( .004, .026, h ) * ( .7 + .55 * n2 ) * mix( .8, 1.15, n1 );
  r.n *= 1. - r.wet * .93;
  return r;
}`;

  window.makeFX = function (o) {
    const { renderer, scene, camera, bike, reduced } = o;
    const q = new URLSearchParams(location.search).get('fx');
    const gl2 = renderer.capabilities.isWebGL2;
    const desktop = innerWidth >= 1000 && !matchMedia('(pointer:coarse)').matches;
    let mirrorOn = gl2 && (q === 'high' || (q !== 'low' && desktop));
    let blurOn = mirrorOn && !reduced;
    const V3 = THREE.Vector3;

    /* textures */
    const tl = new THREE.TextureLoader();
    const px = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
    const SUN = Math.atan2(.51, -.9);   // where the glow sits: behind the bike in the hero shot
    const U = {
      tSky: { value: px(60, 64, 80) }, uSkyA: { value: SUN }, tRoad: { value: px(128, 128, 90) }, tNoise: { value: px(128, 128, 128) }, tCarbon: { value: px(20, 20, 24) },
      uScroll: { value: 0 }, uTime: { value: 0 }, uDist: { value: 0 }, uThr: { value: 0 }, uInvBike: { value: new THREE.Matrix4() }, uPx: { value: 1 }, uBack: { value: new THREE.Vector2() }, uBase: { value: 5 }, uSkyT: { value: 0 }, uTrail: { value: 0 }, uFlow: { value: new THREE.Vector4() }, uAxis: { value: new THREE.Vector4(0, 1, 0, 0) }, uMet: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uMetP: { value: new THREE.Vector2(-1, -1) }
    };
    const tex = (name, key, repeat) => new Promise(res => tl.load(DIR + name, t => {
      t.wrapS = THREE.RepeatWrapping; t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      if (repeat) t.anisotropy = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
      if (key) U[key].value = t; res(t); }, undefined, () => res(null)));
    tex('sky-soft.webp', 'tSky'); tex('road.webp', 'tRoad', true); tex('noise.webp', 'tNoise', true);

    // see-through things that belong to the road or the air must not count as "bike" for the motion blur
    const air = (m, add) => { m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor;
      m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m; };

    /* ---------- HDRI lighting: real dawn sky + studio softboxes, baked once into reflections ---------- */
    const pmrem = new THREE.PMREMGenerator(renderer);
    const lightEnv = hdr => {
      const st = new THREE.Scene();
      if (hdr) st.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: hdr }, a: U.uSkyA },
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
        fragmentShader: `uniform sampler2D t; uniform float a; varying vec3 d;
          void main(){ vec3 n = normalize( d ); float u = ( atan( n.z, n.x ) - a ) / 6.28318 + .5;
            vec3 c = texture2D( t, vec2( u, asin( n.y ) / 3.14159 + .5 ) ).rgb; c = c * c * c * 12.;
            c = mix( vec3( dot( c, vec3( .3, .6, .1 ) ) ), c, .55 ) * vec3( .6, .8, 1.08 ) * mix( .1, .62, smoothstep( -.06, .04, n.y ) );   // the ground half is our dark road, not desert
            gl_FragColor = vec4( c, 1. );
            #include <encodings_fragment>
          }` })));
      else st.background = new THREE.Color(0x06070a);
      const box = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(k), side: THREE.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
      box(5, 1.2, 0, 5, -.5, 7); box(.5, 4, -4, 1.6, 0, 3.4); box(.5, 4, 4, 1.6, 0, 3.4); box(3, .5, 0, 2.2, -5, 3.2); box(3, .5, 0, 2.5, 5, 2.4);
      return pmrem.fromScene(st, 0, .1, 100).texture;
    };
    scene.environment = lightEnv(null);
    const skyReady = tex('sky.webp').then(t => { if (!t) return; const old = scene.environment, env = lightEnv(t); scene.environment = env; old.dispose(); });

    /* ---------- sky ---------- */
    const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { tSky: U.tSky, uSkyA: U.uSkyA, tNoise: U.tNoise, uTime: U.uTime, uBack: U.uBack, uBase: U.uBase, uSkyT: U.uSkyT, uTrail: U.uTrail, uFlow: U.uFlow, uAxis: U.uAxis, uMet: U.uMet, uMetP: U.uMetP },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `${SKY}${BACK} varying vec3 d;
        void main(){ vec3 n = normalize( d ), c = fxSky( n ); c += fxBack( n, c ); gl_FragColor = vec4( c, 0. );
          #include <encodings_fragment>
          gl_FragColor.rgb += ( fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.;   // dither: no banding in the dark gradient
        }` }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

    /* ---------- neon gates: they rush past with the road, and the wet road mirrors them ---------- */
    const gates = new THREE.Group(); scene.add(gates); let gateParts = [];
    const makeGates = () => {
      const W = 4.9, H = 3.7, R = .9, P = new THREE.Path(); P.moveTo(-W, 0); P.lineTo(-W, H - R); P.absarc(-W + R, H - R, R, Math.PI, Math.PI / 2, true); P.lineTo(W - R, H); P.absarc(W - R, H - R, R, Math.PI / 2, 0, true); P.lineTo(W, 0);
      const line = P.getPoints(10), ribbon = half => { const v = [], ix = [], u = []; line.forEach((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        v.push(p.x + nx * half, p.y + ny * half, 0, p.x - nx * half, p.y - ny * half, 0); u.push(0, 0, 1, 0); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
      const geo = ribbon(.34), mats = [[.24, .48, 1], [.24, .48, 1], [.62, .42, 1], [.24, .48, 1], [.9, .95, 1]].map(c => air(new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: { c: { value: new V3(...c) } },
        vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v = uv; vec4 p = modelMatrix * vec4( position, 1. ); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: `uniform vec3 c; varying vec2 v; varying vec3 w; void main(){ float x = abs( v.x - .5 ) * 2., core = smoothstep( .13, .06, x ), halo = pow( 1. - x, 3. ); float d = length( w - cameraPosition );
          float a = smoothstep( 1.4, 3.2, d ) * smoothstep( 21., 9., abs( w.z ) ); gl_FragColor = vec4( mix( c, vec3( 1. ), core * .55 ), ( core * .8 + halo * .30 ) * a ); }` }), true));
      for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(geo, mats[i % 5]); m.frustumCulled = false; m.renderOrder = 4; gates.add(m); gateParts.push(m); }
    };
    const setBackdrop = b => { U.uBack.value.set(b === 'city' ? 1 : 0, b === 'aurora' ? 1 : 0); if (b === 'gates' && !gateParts.length) makeGates(); gates.visible = b === 'gates'; };
    setBackdrop(new URLSearchParams(location.search).get('bg') || LOOK.backdrop);

    // fill light: travels with the camera, so no side of the bike is ever lost in the dark
    const fill = new THREE.DirectionalLight(0xcfdcff, LOOK.fill); scene.add(fill); scene.add(fill.target); fill.target.position.set(0, .7, 0);

    /* ---------- road ---------- */
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, metalness: 0, envMapIntensity: .34 }); air(floorMat);
    floorMat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${SKY}\n${ROAD}`)
        .replace('#include <map_fragment>', 'FxRoad rd = fxRoad( vWp ); diffuseColor.rgb = rd.a * mix( 1., .42, rd.wet );')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .86 - .2 * rd.dirt, .13, rd.wet );')
        .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( rd.n.x, 1.15, rd.n.y, 0. ) ).xyz );')
        .replace('#include <aomap_fragment>', '{ vec3 e = reflectedLight.indirectSpecular; float q = max( e.r, max( e.g, e.b ) ); reflectedLight.indirectSpecular = mix( vec3( dot( e, vec3( .33 ) ) ), e, .4 ) * vec3( .6, .86, 1.3 ) / ( 1. + q * 9. ) * mix( 1., .7, rd.wet ); }')
        .replace('#include <fog_fragment>', `{ float rd_ = length( vWp.xz - cameraPosition.xz ) / 30.; gl_FragColor.a = exp( - rd_ * rd_ ); }`);
    };
    floorMat.customProgramCacheKey = () => 'fx-road';
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);

    // baked contact shadow: how much sky each point of the road sees under the bike and rider
    const contactMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { t: { value: px(255, 255, 255) } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `uniform sampler2D t; varying vec2 v; void main(){ vec2 e = smoothstep( 0., .28, .5 - abs( v - .5 ) ); gl_FragColor = vec4( 0., 0., 0., ( 1. - texture2D( t, v ).r ) * e.x * e.y ); }` });
    tex('ground.webp').then(t => t && (contactMat.uniforms.t.value = t));
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(2, 3.5), air(contactMat)); contact.rotation.x = -Math.PI / 2; contact.position.y = .0072; contact.renderOrder = 2; scene.add(contact);

    /* ---------- planar reflection (desktop): the bike mirrored in the wet road ---------- */
    let mirror = null; const hidden = [sky, floor, contact];
    if (mirrorOn) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, encoding: THREE.sRGBEncoding });
      const cam = new THREE.PerspectiveCamera(), TM = new THREE.Matrix4();
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { tRef: { value: rt.texture }, uTM: { value: TM }, uFar: { value: 10 }, uAsp: { value: 1 }, tRoad: U.tRoad, tNoise: U.tNoise, uScroll: U.uScroll },
        vertexShader: 'uniform mat4 uTM; varying vec4 vR; varying vec3 vWp; void main(){ vec4 w = modelMatrix * vec4( position, 1. ); vWp = w.xyz; vR = uTM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform sampler2D tRef; uniform float uFar, uAsp; varying vec4 vR; varying vec3 vWp; ${ROAD}
          void main(){
            FxRoad rd = fxRoad( vWp ); vec3 v = cameraPosition - vWp; float dist = length( v ); v /= dist;
            vec2 uv = vR.xy / vR.w + rd.n * vec2( .010, .022 );
            float dry = 1. - rd.wet, j = 6.2832 * fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); vec4 c = vec4( 0. );
            for ( int i = 0; i < 8; i ++ ) { float r = sqrt( ( float( i ) + .5 ) / 8. ), a = float( i ) * 2.39996 + j;
              c += texture2D( tRef, uv + vec2( cos( a ), sin( a ) * 2.2 * uAsp ) * r * mix( .0016, .012, dry ), mix( .3, 2.6, dry ) ); }
            float F = .05 + .95 * pow( 1. - clamp( v.y, 0., 1. ), 4. );
            c /= 8.; float k = ( 1. - smoothstep( uFar - 4., uFar, dist ) ) * mix( .5, 1., rd.wet ) * ${f(LOOK.reflection)};
            gl_FragColor = vec4( c.rgb * ( F * 1.7 + .14 ) * k, min( 1., c.a * 1.4 ) * k * .62 );   // the bike also blocks what the road would mirror behind it
          }` });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), mat); mesh.rotation.x = -Math.PI / 2; mesh.position.y = .0095; mesh.renderOrder = 3; scene.add(mesh); hidden.push(mesh);
      const dir = new V3(), up = new V3(), clear = new THREE.Color();
      mirror = { rt, mesh, render() {
        cam.position.set(camera.position.x, -camera.position.y, camera.position.z);
        camera.getWorldDirection(dir); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        cam.up.set(-up.x, up.y, -up.z); cam.lookAt(cam.position.x + dir.x, cam.position.y - dir.y, cam.position.z + dir.z); cam.updateMatrixWorld(true);
        cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        TM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
        mat.uniforms.uFar.value = scene.fog.far; mat.uniforms.uAsp.value = camera.aspect;
        const vis = hidden.map(m => m.visible); hidden.forEach(m => m.visible = false);
        const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.getClearColor(clear); renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
        renderer.setClearColor(clear, 1); renderer.shadowMap.autoUpdate = auto; hidden.forEach((m, i) => m.visible = vis[i]);
      } };
    }

    /* ---------- bike and rider surfaces ---------- */
    const kinds = {
      // carbon: the weave is projected from three sides, because these panels have no UV map
      carbon: ['vec3 w3 = pow( abs( normalize( vBn ) ), vec3( 8. ) ); w3 /= w3.x + w3.y + w3.z; vec3 cp = vBp / .19; vec3 cw = texture2D( tCarbon, cp.zy ).rgb * w3.x + texture2D( tCarbon, cp.xz ).rgb * w3.y + texture2D( tCarbon, cp.xy ).rgb * w3.z; cw = mix( vec3( .14, .142, .16 ), cw, .42 ); diffuseColor.rgb *= cw * cw * 1.7;',
        `roughnessFactor = .5 - .32 * cw.b + ( texture2D( tNoise, vBp.zy * 1.3 ).g - .5 ) * ${f(.12 * LOOK.texture)};`, ''],
      // paint: tiny metallic flakes under a clear coat, plus faint wipe marks
      paint: ['', `roughnessFactor += ( texture2D( tNoise, vBp.zy * 1.3 ).g - .5 ) * ${f(.16 * LOOK.texture)};`,
        `vec3 fc = floor( vBp * 700. ); vec3 fh = fract( sin( vec3( dot( fc, vec3( 12.98, 78.23, 37.71 ) ), dot( fc, vec3( 39.34, 11.13, 83.15 ) ), dot( fc, vec3( 73.15, 52.23, 9.15 ) ) ) ) * 43758.54 ) - .5; normal = normalize( normal + fh * ${f(.16 * LOOK.texture)} / ( 1. + length( vViewPosition ) * .5 ) );`],
      // everything else: roughness is never perfectly even in real life
      part: ['', `roughnessFactor = clamp( roughnessFactor + ( texture2D( tNoise, vBp.zy * 2.1 + vBp.x ).g - .5 ) * ${f(.3 * LOOK.texture)}, .06, 1. );`, ''],
      wheel: ['', '', ''],
      // riding suit: fine leather grain on the dark suit only, never on skin
      rider: ['float suit = 1. - smoothstep( .05, .16, dot( diffuseColor.rgb, vec3( .3, .55, .15 ) ) );',
        `roughnessFactor = clamp( roughnessFactor - suit * ${f(.14 * LOOK.texture)} * texture2D( tNoise, vBp.zy * 2.1 ).g, .1, 1. );`,
        `{ vec3 aw = abs( normalize( vBn ) ); vec2 lu = ( aw.x > aw.y && aw.x > aw.z ? vBp.zy : aw.y > aw.z ? vBp.xz : vBp.xy ) / .085; float lh = texture2D( tNoise, lu ).b * ${f(1.1 * LOOK.texture)} * .001 * suit / ( 1. + length( vViewPosition ) * .12 );
          vec3 sx = dFdx( vViewPosition ), sy = dFdy( vViewPosition ), gA = cross( sy, normal ), gB = cross( normal, sx ); float dt = dot( sx, gA ); dt *= float( gl_FrontFacing ) * 2. - 1.;
          vec2 dh = clamp( vec2( dFdx( lh ), dFdy( lh ) ), -.0012, .0012 ); normal = normalize( abs( dt ) * normal - sign( dt ) * ( - dh.x * gA - dh.y * gB ) ); }`]
    };
    const surface = (mat, kind) => {
      const [col, rough, nrm] = kinds[kind];
      mat.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAO; varying float vAOx; varying vec3 vBp, vBn; uniform mat4 uInvBike;')
          .replace('#include <fog_vertex>', '#include <fog_vertex>\nvAOx = aAO; vBp = ( uInvBike * modelMatrix * vec4( transformed, 1. ) ).xyz; vBn = mat3( uInvBike ) * mat3( modelMatrix ) * objectNormal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAOx; varying vec3 vBp, vBn; uniform sampler2D tNoise, tCarbon;')
          .replace('#include <map_fragment>', '#include <map_fragment>\n' + col)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + nrm)
          .replace('#include <aomap_fragment>', `{ float ao = mix( ${f(1 - .88 * LOOK.shade)}, 1., clamp( vAOx * 1.12, 0., 1. ) ); float nv = clamp( dot( geometry.normal, geometry.viewDir ), 0., 1. );
            reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= clamp( pow( nv + ao, exp2( - 16. * material.specularRoughness - 1. ) ) - 1. + ao, 0., 1. ); reflectedLight.directDiffuse *= mix( ${f(1 - .28 * LOOK.shade)}, 1., ao );
            reflectedLight.directDiffuse *= ${kind === 'rider' ? `mix( .64, ${f(LOOK.bright)}, suit )` : kind === 'paint' ? f(1 + (LOOK.bright - 1) * .35) : f(LOOK.bright)}; reflectedLight.indirectDiffuse *= ${kind === 'rider' ? `mix( 1.05, ${f(LOOK.bright * 1.4)}, suit )` : f(LOOK.bright * 1.15)};
            ${kind === 'rider' ? 'reflectedLight.indirectSpecular *= mix( .3, .55, suit ); reflectedLight.directSpecular *= mix( .25, .55, suit );' : ''} }`)
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + (kind === 'wheel' ? 'gl_FragColor.a = .5;' : ''));   // .5 marks the wheels for the motion blur
      };
      mat.customProgramCacheKey = () => 'fx-' + kind; mat.needsUpdate = true; return mat;
    };

    // baked ambient occlusion: one brightness value per vertex, stored in a small image in the same order as the model files
    const aoList = []; let aoData = null, aoAt = 0;
    const aoFill = () => { if (!aoData) return; aoList.forEach(e => { if (e.done || e.at + e.a.count > aoData.length) return; e.a.array.set(aoData.subarray(e.at, e.at + e.a.count)); e.a.needsUpdate = true; e.done = true; }); };
    const aoReady = new Promise(res => { const im = new Image(); im.onerror = res; im.onload = () => { try {
      const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, im.width, im.height).data, out = new Uint8Array(im.width * im.height); for (let i = 0; i < out.length; i++) out[i] = Math.min(255, d[i * 4] * 1.03);
      aoData = out; aoFill(); } catch (e) {} res(); }; im.src = DIR + 'ao.webp'; });
    const dress = (root, pick) => { // root = a loaded model; pick(mesh) -> kind
      const done = new Map();
      root.traverse(m => {
        if (!m.isMesh || !m.geometry.index) return;
        const n = m.geometry.attributes.position.count, a = new THREE.BufferAttribute(new Uint8Array(n).fill(255), 1, true); m.geometry.setAttribute('aAO', a); aoList.push({ a, at: aoAt }); aoAt += n;
        if (!m.material.isMeshStandardMaterial) return;
        const k = pick(m), key = m.material.uuid + k;
        if (!done.has(key)) done.set(key, surface(m.material.clone(), k));
        m.material = done.get(key);
      });
      aoFill();
    };

    /* ---------- headlight beam: a soft cone of light in the haze ---------- */
    const beamMat = air(new THREE.ShaderMaterial({ depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, tNoise: U.tNoise, uK: { value: 0 } },
      vertexShader: 'varying float t; varying vec3 n, v, p; void main(){ t = uv.y; p = position; vec4 m = modelViewMatrix * vec4( position, 1. ); v = - m.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform float uTime, uK; uniform sampler2D tNoise; varying float t; varying vec3 n, v, p;
        void main(){ float e = abs( dot( normalize( n ), normalize( v ) ) ); float haze = texture2D( tNoise, vec2( p.z * .16 + uTime * .11, p.y * .4 + p.x * .25 ) ).r;
          float a = pow( e, 2.6 ) * pow( t, 1.7 ) * smoothstep( 1., .93, t ) * ( .45 + .9 * haze ) * uK; gl_FragColor = vec4( .78, .87, 1., a ); }` }), true);
    let beam = null; const beamDir = new V3(), beamPos = new V3();
    const headlight = (pos, target) => {
      const L = 3.1, g = new THREE.ConeGeometry(.62, L, 40, 1, true); g.translate(0, -L / 2, 0); g.rotateX(Math.PI / 2);   // tip at the lamp, opening towards -z
      beam = new THREE.Mesh(g, beamMat); beam.position.copy(pos); beam.quaternion.setFromUnitVectors(new V3(0, 0, -1), beamDir.copy(target).sub(pos).normalize()); beam.renderOrder = 6; bike.add(beam); beamPos.copy(pos);
    };

    /* ---------- particles: dust in the air, tyre smoke and exhaust sparks on throttle ---------- */
    const pts = (n, u, vs, fs, order) => { const g = new THREE.BufferGeometry(), r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 4));
      const m = new THREE.Points(g, air(new THREE.ShaderMaterial({ depthWrite: false, uniforms: Object.assign({ uTime: U.uTime, uDist: U.uDist, uThr: U.uThr, uPx: U.uPx }, u), vertexShader: `attribute vec4 r; uniform float uTime, uDist, uThr, uPx; varying float a; ${vs}`, fragmentShader: fs }), true));
      m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
    const DOT = 'varying float a; void main(){ float d = length( gl_PointCoord - .5 ) * 2.; gl_FragColor = vec4( COL, a * smoothstep( 1., .1, d ) ); }';
    const uFront = { value: new V3(0, .8, -1) }, uExh = { value: new V3(0, .4, 1) }, uRear = { value: new V3(0, 0, .7) };
    const dust = reduced ? null : pts(small ? 90 : 260, { uFront }, `uniform vec3 uFront; void main(){
      vec3 p = vec3( ( r.x - .5 ) * 5.4, .04 + r.y * r.y * 1.9, mod( r.z * 11. + uDist, 11. ) - 6. );
      p.xy += vec2( sin( uTime * .5 + r.w * 40. ), cos( uTime * .4 + r.x * 40. ) ) * .05;
      vec3 q = p - uFront; float ax = max( - q.z, 0. ), inb = smoothstep( .3, 0., length( q.xy + vec2( 0., ax * .2 ) ) - ax * .2 ) * step( q.z, 0. ) * exp( - ax * .45 );   // lit up inside the headlight beam
      vec4 m = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * m; a = .8 * inb * smoothstep( .6, 1.8, - m.z ) * smoothstep( 11., 5., - m.z ) * smoothstep( 6., 3.5, abs( p.z ) );
      gl_PointSize = uPx * ( .007 + .011 * r.w ) / - m.z; }`, DOT.replace('COL', '.8,.88,1.'), 7);
    const smoke = reduced ? null : pts(small ? 10 : 22, { uRear }, `uniform vec3 uRear; void main(){ float t = fract( uTime * ( .75 + .3 * r.y ) + r.x );
      vec3 p = uRear + vec3( ( r.z - .5 ) * ( .12 + t * .7 ), .05 + t * ( .1 + .32 * r.w ), t * ( 1.1 + 1.3 * r.y ) ); vec4 m = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * m;
      a = uThr * .085 * smoothstep( 0., .12, t ) * ( 1. - t ) * ( 1. - t ); gl_PointSize = min( uPx * ( .16 + t * .75 ) / - m.z, 420. ); }`, DOT.replace('COL', '.72,.8,.95'), 5);
    const sparks = reduced ? null : pts(small ? 16 : 40, { uExh }, `uniform vec3 uExh; void main(){ float t = fract( uTime * ( 1.5 + r.y ) + r.x ), s = t * .55; vec3 v = vec3( ( r.z - .3 ) * 1.3, .3 + r.w * 1.5, 1.6 + r.y * 2.4 );
      vec3 p = uExh + v * s + vec3( 0., - 4.9 * s * s, 0. ); p.y = max( p.y, .01 ); vec4 m = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * m;
      a = smoothstep( .15, .7, uThr ) * step( .45, fract( r.w * 7. + floor( uTime * ( 1.5 + r.y ) + r.x ) * .618 ) ) * ( 1. - t ); gl_PointSize = uPx * .011 / - m.z + 1.; }`, DOT.replace('COL', '1.,.62,.24'), 7);
    [dust, smoke, sparks].forEach(p => p && hidden.push(p));

    /* ---------- motion blur (desktop, throttle only): the road streaks past and the wheels blur round, the bike stays sharp ---------- */
    let blur = null; const hubs = [new V3(0, .3, -.7), new V3(0, .3, .7)]; let hubR = .3;
    if (blurOn) {
      const rt = new THREE.WebGLMultisampleRenderTarget(4, 4, { format: THREE.RGBAFormat, encoding: THREE.sRGBEncoding, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.samples = 4;
      const u = { t: { value: rt.texture }, uVP: { value: new THREE.Matrix4() }, uIVP: { value: new THREE.Matrix4() }, uCam: { value: new V3() }, uBike: { value: new THREE.Matrix4() }, uInv: U.uInvBike,
        uShut: { value: 0 }, uArc: { value: 0 }, uHub: { value: hubs }, uR: { value: hubR }, uFog: { value: new THREE.Vector2(5, 12) } };
      const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4( position.xy, 0., 1. ); }',
        fragmentShader: `uniform sampler2D t; uniform mat4 uVP, uIVP, uBike, uInv; uniform vec3 uCam, uHub[2]; uniform float uShut, uArc, uR; uniform vec2 uFog; varying vec2 v;
          vec2 pr( vec3 p ){ vec4 c = uVP * vec4( p, 1. ); return c.xy / max( c.w, .05 ) * .5 + .5; }
          void main(){
            vec4 c0 = texture2D( t, v ); vec4 h = uIVP * vec4( v * 2. - 1., 1., 1. ); vec3 d = normalize( h.xyz / h.w - uCam );
            float j = fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); vec3 world = c0.rgb, bike = c0.rgb;
            if ( c0.a < .97 && d.y < -.004 ) {   // road: where was this point a moment ago?
              float far = - uCam.y / d.y, sh = uShut * .5 * ( 1. - smoothstep( uFog.x, uFog.y, far ) ); vec3 p = uCam + d * far, bp = ( uInv * vec4( p, 1. ) ).xyz; sh *= 1. - .93 * smoothstep( .75, .3, abs( bp.x ) ) * smoothstep( 1.55, 1.1, abs( bp.z ) ); vec2 a = pr( p - vec3( 0., 0., sh ) ) - v, b = pr( p + vec3( 0., 0., sh ) ) - v;
              a *= min( 1., .09 / max( length( a ), 1e-5 ) ); b *= min( 1., .09 / max( length( b ), 1e-5 ) ); vec4 s = vec4( 0. );
              for ( int i = 0; i < 16; i ++ ) { float k = ( float( i ) + j ) / 8. - 1.; vec4 c = texture2D( t, v + ( k < 0. ? a * - k : b * k ) ); float w = 1. - smoothstep( .1, .4, c.a ); s += vec4( c.rgb * c.rgb, 1. ) * w; }
              if ( s.a > .5 ) world = sqrt( s.rgb / s.a );
            }
            if ( c0.a > .3 && c0.a < .75 ) {   // wheels: smear around the hub
              vec3 lc = ( uInv * vec4( uCam, 1. ) ).xyz, ld = mat3( uInv ) * d; float px = sign( lc.x ) * .07; vec3 p = lc + ld * ( ( px - lc.x ) / ld.x );
              for ( int k = 0; k < 2; k ++ ) { vec2 q = p.yz - uHub[k].yz; if ( length( q ) < uR * 1.06 && abs( ld.x ) > .12 ) { vec4 s = vec4( 0. );
                for ( int i = 0; i < 16; i ++ ) { float g = ( ( float( i ) + j ) / 16. - .5 ) * uArc, cs = cos( g ), sn = sin( g ); vec2 e = uHub[k].yz + vec2( q.x * cs - q.y * sn, q.x * sn + q.y * cs );
                  vec4 c = texture2D( t, pr( ( uBike * vec4( p.x, e, 1. ) ).xyz ) ); float w = step( .3, c.a ) * step( c.a, .75 ); s += vec4( c.rgb * c.rgb, 1. ) * w; }
                if ( s.a > .5 ) bike = sqrt( s.rgb / s.a ); } }
              gl_FragColor = vec4( bike, 1. ); return;
            }
            gl_FragColor = vec4( mix( world, bike, smoothstep( 0., 1., c0.a ) ), 1. );
          }` });
      const qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); qm.frustumCulled = false; qs.add(qm); const qc = new THREE.Camera();
      blur = { rt, u, render(thr, speed) {
        u.uShut.value = speed * 3 * .034 * thr * LOOK.blur; u.uArc.value = Math.min(.62, speed * 3 / .33 * .016) * thr * LOOK.blur; u.uCam.value.copy(camera.position); u.uBike.value.copy(bike.matrixWorld); u.uR.value = hubR; u.uFog.value.set(scene.fog.near, scene.fog.far);
        renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
        u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uIVP.value.copy(u.uVP.value).invert();
        renderer.render(qs, qc);
      } };
    }

    // one or two shooting stars every few seconds, always inside the part of the sky that is on screen
    const met = [{ t: -1.5, d: 1 }, { t: -5, d: 1 }], look = new V3(); let lastT = null;
    const spawn = (m, i) => { camera.getWorldDirection(look); const az = Math.atan2(look.z, look.x) * 180 / Math.PI, el = Math.asin(look.y) * 180 / Math.PI, half = camera.fov / 2, wide = Math.min(20, half * camera.aspect * .8), s = Math.random() < .5 ? -1 : 1;
      const top = el + half - 1.5, low = Math.max(el + half * .35, 3); U.uMet.value[i].set(az - s * wide * (.2 + Math.random() * .6), low + (top - low) * (.55 + .45 * Math.random()), s * (9 + Math.random() * 7) * Math.min(1, wide / 12), -(3 + Math.random() * 3)); m.d = .8 + Math.random() * .5; };
    const skyTick = s => { const dt = lastT === null ? 0 : Math.min(.1, Math.max(0, s.time - lastT)); lastT = s.time; if (reduced) return;
      // which way does the camera look? Beside the bike the world slides past sideways; in front of or behind it, it runs along the road
      camera.getWorldDirection(look); const st = (v, a, b) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
      const side = -Math.sign(look.x) * st(Math.abs(look.x), .38, .82) * Math.min(1, Math.max(.4, camera.aspect)), t = st(Math.abs(look.z), .78, .92),   // a phone sees a narrow slice of the horizon, so the same slide would look twice as fast there
            ax = U.uAxis.value, turn = (v, n) => ((v % n) + n) % n;
      const run = s.speed * .42 + s.speed * s.speed * .085, go = run * LOOK.starSpeed, hill = run * LOOK.hillSpeed * side, fl = U.uFlow.value;   // degrees per second: a slow drift when cruising, quicker on throttle or a fast scroll
      ax.x = t; ax.y = look.z > 0 ? 1 : -1; ax.z = turn(ax.z + dt * go * 1.3 * ax.y, 512 * 10); ax.w += (s.thr * .16 * ax.x * ax.y - ax.w) * Math.min(1, dt * .9);
      U.uSkyT.value = turn(U.uSkyT.value + dt * (1 + s.thr * (LOOK.auroraRush - 1) * side), 1000);
      fl.x = turn(fl.x + dt * go * side, 360); fl.y = turn(fl.y + dt * go * side * .62, 360); fl.z = turn(fl.z + dt * hill * .5, 360); fl.w = turn(fl.w + dt * hill * 1.05, 360);   // far ridge slow, near ridge twice as fast: that gives the depth
      U.uTrail.value += (Math.min(1, Math.max(0, (s.speed - 1.4) / 3.6)) * .45 * Math.max(Math.abs(side), ax.x) - U.uTrail.value) * Math.min(1, dt * 5);
      met.forEach((m, i) => { const was = m.t; m.t += dt; if (was < 0 && m.t >= 0) spawn(m, i); const p = m.t < 0 ? -1 : m.t / m.d; if (p >= 1) m.t = -(3 + Math.random() * 5) * (i ? 1.7 : 1); U.uMetP.value.setComponent(i, p >= 1 ? -1 : p); }); };

    const size = new THREE.Vector2();
    const fx = {
      U, air, dress, mirror, setBackdrop, met, headlight, hidden, ready: Promise.all([skyReady, aoReady]), get level() { return (mirrorOn ? 1 : 0) + (blurOn ? 2 : 0); },
      wheelHubs(front, rear, r) { hubs[0].copy(front); hubs[1].copy(rear); hubR = r; uRear.value.set(rear.x, 0, rear.z + .1); },
      exhaust(p) { uExh.value.copy(p); },
      resize() { renderer.getDrawingBufferSize(size); U.uPx.value = size.y / (2 * Math.tan(camera.fov * Math.PI / 360)); if (mirror) mirror.rt.setSize(Math.max(2, size.x >> 1), Math.max(2, size.y >> 1)); if (blur) blur.rt.setSize(size.x, size.y); },
      stepDown() { if (mirrorOn) { mirrorOn = false; mirror.mesh.visible = false; return true; } if (blurOn) { blurOn = false; return true; } return false; },   // called when frames run slow
      render(s) { // s = { time, dist, speed, thr }
        skyTick(s); U.uTime.value = s.time % 3600; U.uScroll.value = s.dist % LOOP; U.uDist.value = s.dist % 1100; U.uThr.value = s.thr;
        bike.updateMatrixWorld(true); U.uInvBike.value.copy(bike.matrixWorld).invert(); sky.position.copy(camera.position); U.uBase.value = .25; contact.position.x = bike.position.x; contact.position.z = bike.position.z;
        camera.updateMatrixWorld(true); fill.position.set(camera.position.x, camera.position.y + 1.1, camera.position.z);
        if (gates.visible) gateParts.forEach((m, i) => { m.position.z = (i * 4.8 + s.dist) % 48 - 30; });
        if (beam) { uFront.value.copy(beamPos).applyMatrix4(bike.matrixWorld); const hx = camera.position.x - uFront.value.x, hz = camera.position.z - uFront.value.z; beamMat.uniforms.uK.value = .2 * LOOK.beam * (1 - .72 * Math.pow(Math.max(0, -hz / Math.hypot(hx, hz)), 6)); }   // looking straight into the lamp: keep it subtle
        if (mirrorOn) mirror.render();
        if (blurOn && s.thr > .03) blur.render(s.thr, s.speed); else renderer.render(scene, camera);
      }
    };
    return fx;
  };
})();

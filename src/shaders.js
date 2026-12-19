function compileShaders(gl) {
  const header = `#version 300 es
 precision highp float; precision highp int;
 precision highp sampler2D;
 uniform vec3 eye,forward,right,up,anchor;
 uniform vec2 lens;
 uniform vec3 regionFocus;
 uniform vec4 wake[3];
 uniform float time,folded;
 uniform bool pilotSeat;
 vec3 hangar(vec3 p){
  return vec3(dot(p,vec3(.4472136,0.,-.8944272))/79.,dot(p,vec3(-.29427,.94363,-.14714))/79.,-dot(p,vec3(.844,.329,.422))/110.);
 }
 uniform sampler2D sandMap,grainMap;
 const vec3 light=vec3(.844,.329,.422);
 vec3 lx=vec3(.4472136,0.,-.8944272);
 vec3 ly=vec3(-.29427,.94363,-.14714);
 vec3 region(vec3 p){
  vec3 q=p-regionFocus;
  return vec3(dot(q,lx)/283.,dot(q,ly)/283.,-dot(q,light)/520.);
 }
 vec4 project(vec3 p){
  vec3 rel=p-eye;
  float d=dot(rel,forward);
  return vec4(dot(rel,right)*lens.x,dot(rel,up)*lens.y,d*1.000004-.055,d);
 }
 vec3 sunspace(vec3 p){
  vec3 off=p-anchor;
  return vec3(dot(off,lx)/23.,dot(off,ly)/23.,-dot(off,light)/560.);
 }
 vec4 ground(vec2 p){
  return textureLod(sandMap, (p+2049.)/4096.,0.);
 }
 float elevation(vec2 p){
  return dot(ground(p).rg,vec2(255.,.99609375));
 }
 `;
  const common = `
 float noise(vec2 p){return texture(grainMap,p/512.).r;}
 float fbm(vec2 p){
   return .50*noise(p)+.27*noise(p*2.14)+.15*noise(p*4.6)+.08*noise(p*9.7);
 }
 vec3 atmosphere(vec3 d){
   float h=max(.0,d.y);
   float sun=max(0.,dot(d,light));
   vec3 air=mix(vec3(1.06,.766,.509),vec3(.098,.193,.299),1.-exp(-h*4.24));
   float cloud=fbm(d.xz/(.19+h)*vec2(3.2,13.)+time*.002);
   air+=vec3(.225,.192,.157)*smoothstep(.48,.83,cloud)*smoothstep(.05,.26,h);
   return air+vec3(1.,.73,.39)*(.44*pow(sun,9.)+1.1*pow(sun,135.)+9.*smoothstep(.99984,.99997,sun));
 }
 vec3 grade(vec3 c){
  c=max(vec3(0.),c);
  vec3 v=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(v,0.,1.),vec3(.5));
 }
 uniform highp sampler2DShadow shadows,fieldShadows;
 uniform highp sampler2DShadow regionMap;
 float localShadow(vec3 p,vec3 n){
  vec3 u=region(p+n*.23)*.5+.5;
  if(any(greaterThan(abs(u-.5),vec3(.5))))return 1.;
  float a=texture(regionMap,u-vec3(0.,0.,.00021));
  return mix(a,1.,smoothstep(.41,.5,max(abs(u.x-.5),abs(u.y-.5))));
 }
 float visibility(vec3 p,vec3 n){
  vec3 uv=sunspace(p+.017*n)*.5+.5;
  vec3 staticUv=hangar(p+.047*n)*.5+.5;
  float airfield=1.;
  if(length(p)<76.) airfield=texture(fieldShadows,staticUv-vec3(0.,0.,.00039));
  float border=max(abs(uv.x-.5),abs(uv.y-.5));
  if(border>.50||uv.z<.0||uv.z>1.)return airfield;
  float sum=0.;
  uv.z-=.0000148;
  for(int i=-1;i<=1;i++)
   for(int j=-1;j<=1;j++)
  sum+=texture(shadows,uv+vec3(float(i),float(j),0.)/2048.);
  return min(airfield,mix(sum/9.,1.,smoothstep(.45,.5,border)));
 }
 vec3 haze(vec3 color,vec3 pos){
  vec3 delta=pos-eye;
  float d=length(delta);
  float s=max(dot(normalize(delta),light),0.);
  vec3 fog=mix(vec3(.84,.507,.295),vec3(1.06,.766,.509),smoothstep(1300.,5200.,d))+vec3(1.,.73,.39)*.44*pow(s,9.);
  float atmo=exp(-.0018*max(0.,(eye.y+pos.y)*.5));
  float tau=(.000305*d+.29*(1.-exp(-.0012*d)))*atmo;
  tau*=mix(1.,.38,smoothstep(70.,410.,eye.y));
  float opacity=1.-exp(-tau);
  opacity=mix(opacity,1.,smoothstep(2600.,7000.,d));
  return mix(color,fog,opacity);
 }
 `;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, header + src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    const loc = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      loc[name] = gl.getUniformLocation(p, name);
    }
    gl.useProgram(p);
    ['sandMap', 'grainMap', 'shadows', 'displayMap', 'fieldShadows', 'dialMap', 'markMap', 'regionMap', 'pathMap'].forEach((k, i) => { if (loc[k])
      gl.uniform1i(loc[k], i); });
    return { p, loc };
  }
  const sky = program(`out vec2 uv;void main(){
   uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(uv,0.,1.);
 }`, common + `in vec2 uv;out vec4 color;void main(){
   vec3 d=normalize(forward+uv.x*right/lens.x+uv.y*up/lens.y);
   color=vec4(grade(atmosphere(d)),1.);
 }`);
  const land = program(`layout(location=0)in vec2 grid;
 out vec3 world;
 void main(){
  vec2 p=floor(eye.xz*.5)*2.+grid;
  float rise=0.;
  for(int i=0;i<3;i++){
   vec2 d=p-wake[i].xy;float h=dot(d,wake[i].zw);
   float side=abs(dot(d,vec2(-wake[i].w,wake[i].z)));
   rise+=exp(-side*side*.0029-h*h*.00036)*4.7;
  }
  world=vec3(p.x,elevation(p)+rise,p.y);
  gl_Position=project(world);
 }`, common + `in vec3 world;out vec4 color;
 uniform vec3 aircraft;
 uniform float wash;
 void main(){
  vec2 p=world.xz;
  float dist=length(world-eye);
  vec4 surface=ground(p);
  vec2 slope=vec2(elevation(p+vec2(1.5,0))-elevation(p-vec2(1.5,0)),elevation(p+vec2(0,1.5))-elevation(p-vec2(0,1.5)))/3.;
  float rocky=surface.a;
  float layers=world.y*.71+fbm(p*.031)*2.6;
  float strata=.7*sin(layers)+.26*sin(layers*4.7)+.25*sin(layers*11.2+fbm(p*.43));
  strata*=1.-smoothstep(315.,1200.,dist);
  float ridge=clamp((elevation(p)*2.-elevation(p+vec2(3.,2.))-elevation(p-vec2(3.,2.)))*.6,0.,1.);
  float stream=fbm(vec2(p.x*.047-time*.59,p.y*.163-p.x*.06)+.7*fbm(p*.03));
  float exposed=(1.-rocky)*ridge*smoothstep(.27,.79,stream);
  float grit=fbm(p*1.4);
  float streak=fbm(vec2(.064*p.x,.21*p.y)+grit*.31);
  float wind=sin(p.x*6.5+p.y*17.+6.*noise(p*.52)+2.*noise(p*1.73)+sin(p.y*1.65+p.x*1.43));
  slope+=vec2(.33,1.)*wind*.125*exp(-dist*.032);
  slope+=vec2(grit-.5,noise(p*3.)-.5)*(.13+rocky*.7);
  float furrow=0.;
  for(int i=0;i<3;i++){
   vec2 delta=p-wake[i].xy,d=wake[i].zw,v=vec2(-d.y,d.x);
   float longitudinal=dot(d,delta),side=dot(v,delta);
   slope-=exp(-side*side*.0029-longitudinal*longitudinal*.00036)*vec2(.027*side*v+.00338*longitudinal*d);
   furrow+=exp(-side*side*.0028-longitudinal*longitudinal*.00018);
  }
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  float lit=max(0.,dot(n,light))*surface.b*visibility(world,n)*localShadow(world,n);
  vec3 sand=mix(vec3(.429,.195,.092),vec3(.775,.487,.292),.24+.32*fbm(p*.071)+.37*fbm(p*.009));
  vec3 stone=vec3(.225,.127,.072)*(.69+.53*grit+.26*strata+.18*fbm(p*.069));
  float spice=1.-smoothstep(44.,114.,length((p-vec2(-210.,-400.))*vec2(.9,1.18))+33.*(fbm(p*.041)-.42));
  sand=mix(sand,vec3(.48,.112,.026)*(.8+.29*grit),spice*.9);
  sand*=1.+furrow*(.18+.38*grit);
  vec3 diffuse=mix(sand,stone,rocky);
  diffuse*=.68+.23*grit+.065*noise(p*35.)+.3*streak;
  float track=abs(abs(p.x+.016*sin(.8*p.y))-5.77);
  float lane=1.-smoothstep(.09,.141,track);
  diffuse*=1.-(.06+.12*step(.4,fract(p.y*4.)))*lane*(1.-smoothstep(22.,63.,length(p)));
  
  vec3 base=diffuse*(vec3(.213,.239,.306)*(.67+.33*n.y)+lit*vec3(2.44,1.916,1.41));
  base+=vec3(.25,.171,.095)*exposed*(.6+lit);
  base+=vec3(.105,.062,.035)*pow(max(0.,dot(n,normalize(light+normalize(eye-world)))),23.)*lit*(1.-rocky);
  float veil=smoothstep(.53,.83,stream)*smoothstep(35.,135.,dist)*(1.-rocky);
  base=mix(base,vec3(.886,.54,.29),veil*.096);
  float bands=fbm(vec2(dot(p,vec2(.21,.11)),dot(p,vec2(-.012,.023)))+1.6*fbm(p*.017));
  base*=1.+(bands-.5)*.31*smoothstep(35.,190.,dist);
  vec2 rel=p-aircraft.xz;
  float occ=exp(-dot(rel,rel)*.055-max(0.,aircraft.y-world.y)*.28);
  base*=1.-.54*occ;
  float plume=fbm(p*.45-normalize(rel+.01)*(2.2*sin(time*.84))+time*.85);
  base=mix(base,vec3(.97,.63,.36),wash*.54*smoothstep(.3,.84,plume)*exp(-length(rel)*.108));
  color=vec4(grade(haze(base,world)),1.);
 }`);
  const shipVS = `layout(location=0)in vec3 vertex;
 layout(location=1)in vec3 normal;
 layout(location=2)in float material;
 layout(location=3)in float ao;
 uniform mat3 body,local;
 uniform vec3 origin,pivot;
 uniform int pass;
 out vec3 world,norm,object;
 out float exposure;
 flat out int id;
 void main(){
  object=vertex;
  norm=body*local*normal;
  world=origin+body*(local*vertex+pivot);
  id=int(material+.5);exposure=ao;
  gl_Position=pass==3?vec4(hangar(world),1.):pass==1?vec4(sunspace(world),1.):project(world);
 }`;
  const shadow = program(shipVS, `flat in int id;void main(){if(id==7||id==18)discard;}`);
  const ship = program(shipVS, common + `
 in vec3 world,norm,object;in float exposure;flat in int id;
 uniform int pass;
 uniform sampler2D displayMap,dialMap,markMap;
 out vec4 color;
 const vec3 paint[17]=vec3[17](
 vec3(.143,.133,.104),vec3(.177,.165,.126),vec3(.04,.042,.039),vec3(.248,.235,.186),
 vec3(.43,.42,.38),vec3(.019,.021,.02),vec3(.115,.078,.046),vec3(.14,.183,.19),
 vec3(.106,.108,.098),vec3(.29,.18,.085),vec3(.09,.42,.34),
 vec3(.65,.58,.41),vec3(.98,.12,.02),vec3(.91,.48,.07),vec3(.084,.052,.033),vec3(.18,.14,.08),vec3(.01));
 void main(){
  bool glass=id==7;
  if((pass==2)!=glass)discard;
  vec3 v=normalize(eye-world),n=normalize(norm);
  if(dot(v,n)<0.)n=-n;
  vec3 r=reflect(-v,n);
  float facing=clamp(dot(n,v),0.,1.);
  float rim=pow(1.-facing,5.);
  vec2 p=object.xz+object.y*vec2(.614,.872);
  float grain=noise(p*286.);
  float mottling=fbm(p*12.);
  float scratches=smoothstep(.83,.99,noise(p*vec2(510.,24.)));
  float direct=visibility(world,n)*max(0.,dot(n,light));
  if(glass){
   vec3 reflection=mix(vec3(.35,.232,.128),atmosphere(r),smoothstep(-.15,.12,r.y));
   bool inside=pilotSeat&&distance(world,eye)<5.;
   float fresnel=pow(1.-facing,2.8);
   vec3 coat=vec3(.019,.021,.018)+(reflection*vec3(.32,.245,.19))*(.21+fresnel*1.2);
   coat+=vec3(.17,.11,.053)*pow(max(0.,dot(light,r)),89.);
   if(inside)coat=reflection*.59;
   color=vec4(grade(haze(coat,world)),inside?.064+rim*.17:.795+fresnel*.15);

   return;
  }
  if(id==17){
   vec2 st=(object.xy-vec2(1.082,2.30))/vec2(-.238,-.238)+.5;
   color=vec4(texture(dialMap,st).rgb*(.97+direct*.29),1.);
   return;
  }
  if(id==18){
   vec2 uv=vec2(-(object.z+1.22)*sign(object.x)/.652+.5,(4.17-object.y)/.28);
   vec4 mark=texture(markMap,uv);
   if(mark.a<.45||grain<.13)discard;
   color=vec4(grade(haze(mark.rgb*(.22+.78*direct)*(.58+mottling*.54),world)),1.);
   return;
  }
  vec3 albedo=paint[id]*(.68+.45*mottling+.15*grain);
  if(id<5||id==8)albedo+=.029*scratches;
  float shine=id==4?148.:id==3?79.:id==14?18.:38.;
  float spec=pow(max(dot(light,r),0.),shine);
  if(id<=4 || id==8) {
   float edgeWear=smoothstep(.59,.82,fbm(p*vec2(32.,83.)));
   albedo+=.047*edgeWear;
   albedo*=.89+.24*fbm(p*2.31);
  }
  vec3 ambient=mix(vec3(.328,.21,.13),vec3(.36,.45,.56),n.y*.5+.5);
  vec3 c=albedo*(ambient*exposure+vec3(2.74,2.1,1.51)*direct);
  c+=direct*spec*vec3(1.,.86,.72)*(id==4?3.:.61);
  c+=mix(vec3(.13,.085,.05),vec3(.32,.35,.41),r.y*.5+.5)*exposure*(rim*.81+.043);
  c*=1.-folded*.56;
  if(id==12||id==13)c+=paint[id]*1.44;
  if(id==16){
   vec2 t=(object.xy-vec2(0.,2.224))/vec2(.454,.234)+.5;
   c=texture(displayMap,vec2(t.x,1.-t.y)).rgb;
  }
  color=vec4(grade(haze(c,world)),pass==4?.084:1.);
 }`);
  const dust = program(`
 out vec2 coord;out float fade;
 uniform vec3 aircraft;uniform float wash;
 float hash(float a){return fract(sin(a*78.211)*8135.446);}
 void main(){
  float seed=float(gl_InstanceID)+.7;
  float age=fract(time*(.37+hash(seed)*.17)+hash(seed+51.));
  float angle=hash(seed+6.)*6.283;
  vec3 center=aircraft+vec3(cos(angle)*(1.+age*12.),age*(.7+3.*hash(seed+17.)),sin(angle)*age*11.);
  coord=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  vec3 pos=center+(right*coord.x+up*coord.y*.62)*(1.3+age*4.);
  fade=wash*.194*sin(age*3.14159);
  gl_Position=project(pos);
 }`, common + `in vec2 coord;in float fade;out vec4 color;
 void main(){
 float alpha=(1.-smoothstep(.03,1.,length(coord)))*fade*fbm(coord*7.+time);
 color=vec4(.942,.798,.61,alpha);
 }`);
  const bodies = program(`layout(location=0) in vec3 vertex;
 layout(location=1) in vec3 tint;
 uniform vec3 basePos;
 uniform int beast,depthOnly;
 uniform sampler2D pathMap;
 out vec3 pos,albedo,rest;
 vec3 pathAt(float s){
   float k=clamp(s+4.,0.,254.9);int i=int(k);
   return mix(texelFetch(pathMap,ivec2(i,beast),0),texelFetch(pathMap,ivec2(i+1,beast),0),fract(k)).xyz;
 }
 void main(){
   albedo=tint;rest=vertex;
   if(beast<0)pos=basePos+vertex;
   else{
  vec3 tangent=normalize(pathAt(vertex.z+1.)-pathAt(vertex.z-1.));
  vec3 side=normalize(cross(vec3(0.,1.,0.),tangent));
  vec3 vertical=cross(tangent,side);
  pos=pathAt(vertex.z)+basePos.x*(side*vertex.x+vertical*vertex.y);
   }
   gl_Position=depthOnly==1?vec4(region(pos),1.):project(pos);
 }`, common + `
 in vec3 pos,albedo,rest;
 uniform int depthOnly,beast;out vec4 color;
 void main(){
   if(depthOnly==1){color=vec4(1.);return;}
   vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
   vec3 v=normalize(eye-pos);
   if(dot(n,v)<0.)n=-n;
   vec2 st=rest.xz+vec2(.41,.79)*rest.y;
   float f=fbm(st*.86),s=fbm(st*6.);
   float strata=sin(rest.y*3.2+f*2.+sin(rest.x*.36)+rest.z*.27);
   float worn=.49+.56*f+.37*s+.108*strata;
   if(beast<0 && rest.y>1.){
   float cuts=fbm(vec2(rest.x+rest.z,rest.y*5.+f*3.)*.34);
   worn*=.7+.54*cuts;
   }
   if(beast>=0){
  float plates=sin(atan(rest.y,rest.x)*87.+1.45*f);
  worn*=.85+.24*plates+.18*fbm(rest.xy*4.);
   }
   float lightness=localShadow(pos,n)*max(0.,dot(n,light));
   vec3 c=albedo*worn*(vec3(.255,.24,.23)*(.73+.27*n.y)+vec3(2.34,1.83,1.37)*lightness);
   c+=vec3(.116,.081,.044)*pow(1.-clamp(dot(n,v),0.,1.),3.)*s;
   if(beast>=0 && rest.z<19. && length(rest.xy)<13.4)
   c*=.08+.88*smoothstep(4.,13.4,length(rest.xy));
   if(beast<0)c*=.62+.38*smoothstep(0.,6.,rest.y);
   if(albedo.r>2.)c=albedo;
   color=vec4(grade(mix(c,haze(c,pos),.47+.53*smoothstep(140.,450.,distance(eye,pos)))),1.);
 }`);
  const cloud = program(`out vec2 uv;out float density;
 uniform vec3 point;uniform float strength;
 float random(float i){return fract(sin(81.34*i)*13233.2);}
 void main(){
  float i=float(gl_InstanceID)+1.,t=fract(time*(.31+.21*random(i))+random(i+7.));
  float a=random(i+11.)*6.283,r=7.+36.*t;
  vec3 p=point+vec3(r*cos(a)+10.*t,2.+t*(6.+random(i+6.)*31.),r*sin(a));
  uv=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  density=strength*.32*sin(3.14*t);
  gl_Position=project(p+(uv.x*right+uv.y*up*.83)*(6.+t*13.));
 }`, common + `in vec2 uv;in float density;out vec4 color;
 void main(){color=vec4(.91,.722,.51,density*(1.-smoothstep(.14,1.,length(uv)))*fbm(uv*4.+time*.65));}`);
  return { sky, land, shadow, ship, dust, bodies, cloud };
}


// Procedural scenery and the ring mesh that follows each moving centreline.

export { compileShaders };

import {fishRigScale} from "./fish.mjs?v=39";
// V19 · Working skiff and an overloaded deck. All dimensions are in metres. Boat-local +X is the bow,
// +Z faces the fish. Only instantiated for this lobby event, then reused.
const {PI, sin, cos, min, max, sqrt, abs, exp, atan2}=Math;
const tau=2*PI, clamp=(x,a=0,b=1)=>max(a,min(x,b)), lerp=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,t){const q=clamp((t-a)/(b-a));return q*q*(3-2*q)}
const turn=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t;
const cream=0xede5c9,teal=0x125461,navy=0x182e3e,rubber=0x172328,
  rope=0xcdb487,gold=0xedab36,coral=0xeb5631,alloy=0x8297a0,skin=0xb96844;

// Batch immobile details into their articulated part. Linear vertex colours
// carry grain and local contact occlusion, independently of the sun and fog.
function workshop(T){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:.045,side:T.DoubleSide});
  // Material-space detail follows each garment rather than sliding across
  // it as the skiff pitches. Fade frequencies smaller than a screen pixel.
  material.onBeforeCompile=shader=>{
    const vary='varying vec3 vFibre; varying float vGrain;\n';
    shader.vertexShader=vary+'attribute float grain;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vFibre=position; vGrain=grain;');
    shader.fragmentShader=vary+`
      float fibreHash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1099,.1277));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float fibreNoise(vec2 uv){
        vec2 c=floor(uv),f=fract(uv);f=f*f*(3.-2.*f);
        return mix(mix(fibreHash(c),fibreHash(c+vec2(1.,0.)),f.x),mix(fibreHash(c+vec2(0.,1.)),fibreHash(c+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vFibre*vec3(1.,1.19,1.13);
      float fRough=0.;
      vec3 fw=fwidth(p);
      float fade=1.-smoothstep(.004,.023,length(fw));
      if(vGrain>.5 && vGrain<1.5){
        vec2 st=vec2(p.x,p.y+p.z);
        float waves=fibreNoise(st*vec2(4.7,11.));
        float ring=st.y*217.+4.4*waves+1.48*sin(st.x*23.+17.*st.y);
        float band=sin(ring);
        float pore=(fibreNoise(st*vec2(49.,310.))-.5)*fade;
        float grain=.125*band+.06*sin(2.9*ring+.31*p.x)+.051*cos(4.1*ring);
        float stain=.39+fibreNoise(st*vec2(5.,18.))*.61;
        diffuseColor.rgb*=mix(vec3(.71,.65,.56),vec3(1.03,1.05,.98),stain)*(1.+grain*fade+.31*pore);
        fRough=.095*band*fade+.14*(1.-stain);
      }else if(vGrain<2.5 && vGrain>1.5){
        float ridges=.5*cos((p.x+p.z)*490.)+.5*sin(p.y*505.);
        float panel=fibreNoise(vec2(p.x+p.z,p.y)*47.);
        diffuseColor.rgb*=.89+.19*panel+.123*ridges*(1.-smoothstep(.002,.008,length(fw)));
        fRough=.15+.11*(panel-.5);
      }else if(vGrain<3.5 && vGrain>2.5){
        vec2 st=vec2(p.x,(p.z+.76*p.y));
        float oxidation=fibreNoise(st*vec2(7.,29.));
        float chip=smoothstep(.71,.87,oxidation+.16*fibreNoise(st*vec2(42.,129.)))*fade;
        diffuseColor.rgb=mix(diffuseColor.rgb*(.89+.21*oxidation),vec3(.265,.227,.162),chip*.69);
        fRough=mix(-.325,.12,chip);
      }else if(vGrain>3.5){
        float strand=sin(630.*(p.x+.477*p.y+p.z))+sin(549.*(p.z+.513*p.y-p.x))*.32;
        diffuseColor.rgb*=.97+.20*strand*(1.-smoothstep(.002,.009,length(fw)));
        fRough=.20;
      }
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+fRough,.14,.96);
    `);
  };
  const wood=new Set([0x8b512f,0xbb7743,0x81502d,0x9d623a,0xae734a,0xb77f55,0x704128,0xb07341,0xbf8852,0x8a4c2d,0x824124,0xab713a]);
  const paint=new Set([teal,cream,navy,alloy,0x347775,0x2f4c4e,0x9eafa7,0x3d5250]);
  const colors=new Map(),tmp=new T.Vector3(),Y=new T.Vector3(0,1,0),q=new T.Quaternion();
  function part(parent,name,build){
    const p=[],c=[],idx=[],grain=[];
    const cloth=/Куртка|Штаны|непромоканец|шапка/.test(name);
    function vertex(x,y,z,tint,shade=1){
      if(!colors.has(tint))colors.set(tint,new T.Color(tint));
      const color=colors.get(tint);
      p.push(x,y,z);c.push(color.r*shade,color.g*shade,color.b*shade);grain.push(wood.has(tint)?1:cloth?2:tint===rope?4:paint.has(tint)?3:0);
    }
    function grid(n,m,f,loop=false,flip=false){
      const stride=loop?n:n+1,start=p.length/3;
      for(let j=0;j<=m;j++){
        for(let i=0;i<stride;i++)f(i/n,j/m,i,j);
        if(!j)continue;
        for(let i=0;i<n;i++){
          const a=start+(j-1)*stride+i,b=start+(j-1)*stride+(i+1)%stride;
          if(flip)idx.push(a,a+stride,b,b,a+stride,b+stride);
          else idx.push(a,b,a+stride,b,b+stride,a+stride);
        }
      }
    }
    function egg(tint,x,y,z,rx,ry,rz,n=12,m=8,tilt=0){
      const s=sin(tilt),a=cos(tilt);
      grid(n,m,(u,v)=>{
        const t=(v-.5)*PI,lat=max(.0001,cos(t)),xx=rx*lat*sin(u*tau),yy=ry*sin(t);
        vertex(x+a*xx-s*yy,y+s*xx+a*yy,z+rz*lat*cos(u*tau),tint,.79+.21*v);
      },true);
    }
    function box(tint,x,y,z,w,h,d,tilt=0,angle=0){
      const s=sin(tilt),a=cos(tilt),ca=cos(angle),sa=sin(angle);
      const X=w/2,H=h/2,Z=d/2;
      const vs=[[-X,-H,Z],[X,-H,Z],[X,H,Z],[-X,H,Z],[-X,-H,-Z],[X,-H,-Z],[X,H,-Z],[-X,H,-Z]];
      for(const face of [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]]){
        const b=p.length/3;
        for(const k of face){
          const [vx,vy,vz]=vs[k],xx=vx*a-vy*s;
          vertex(x+xx*ca+vz*sa,y+vx*s+vy*a,z-xx*sa+vz*ca,tint,vy<0?.75:1);
        }
        idx.push(b,b+1,b+2,b,b+2,b+3);
      }
    }
    // Each profile station is [height, width, depth?, z offset?, colour?, shade?].
    function lathe(tint,x,y,z,profile,n=18,ripple=0){
      grid(n,profile.length-1,(u,v,i,j)=>{
        const [h,w,d=w,z0=0,ink=tint,shade=1]=profile[j];
        const t=u*tau,l=1+ripple*(sin(t*5+j*1.2)+.45*cos(t*9+j*.4));
        vertex(x+w*l*sin(t),y+h,z+z0+d*l*cos(t),ink,shade*(1+.025*sin(31*u+4*j)));
      },true);
    }
    function tube(tint,a,b,r,top=r,n=8){
      tmp.fromArray(b);tmp.x-=a[0];tmp.y-=a[1];tmp.z-=a[2];q.setFromUnitVectors(Y,tmp.normalize());
      grid(n,1,(u,v,i,j)=>{
        const pt=j?b:a,rad=j?top:r;
        tmp.set(sin(u*tau)*rad,0,cos(u*tau)*rad).applyQuaternion(q);
        vertex(pt[0]+tmp.x,pt[1]+tmp.y,pt[2]+tmp.z,tint,.91+.09*v);
      },true);
    }
    function cord(tint,points,r,n=6){
      for(let i=1;i<points.length;i++)tube(tint,points[i-1],points[i],r,r,n);
    }
    build({box,egg,tube,lathe,grid,vertex,cord});
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(p,3));
    g.setAttribute("color",new T.Float32BufferAttribute(c,3));
    g.setAttribute("grain",new T.Float32BufferAttribute(grain,1));
    g.setIndex(idx);g.computeVertexNormals();
    const m=new T.Mesh(g,material);m.name=name;parent.add(m);return m;
  }
  return part;
}

function skiff(part,boat,frame){
  part(boat,"Ялик · Ласточка",({box,egg,tube,grid,vertex,lathe,cord})=>{
    const width=u=>.855*(.86+.28*u-1.126*u**4), sheer=u=>.465+.22*u**4+.065*(1-u)**3;
    // Painted lapstrake planks, boot stripe, capped gunwale and inside skin.
    const boards=[[-.385,.035,0x12363b],[-.265,.58,0x15444b],[-.055,.803,0x165758],
      [.021,.84,0xe49237],[.043,.855,0x114252],[.126,.882,0x176170],
      [.211,.923,0xbad4ce],[.298,.947,0xdfe4d3],[.382,.967,cream],[.417,.99,0x1a505d],[.466,1,0x884e2a]];
    for(const side of [-1,1]){
      for(let j=1;j<boards.length;j++){
        const [lo,r0,tint]=boards[j-1],[hi,r1]=boards[j];
        grid(66,4,(u,v)=>{
          const y=lerp(lo,hi,v),wear=.90+.052*sin(93*u+37*y)+.036*cos(167*u+v*21);
          const ledge=(j>=4?.012:0)*(1-v)**6;
          vertex(-2.24+4.92*u,y+(sheer(u)-.465)*(.32+1.46*y)+.11*u**10,
            side*(width(u)*lerp(r0,r1,v)+ledge),tint,wear*(.82+.18*smooth(.02,.45,v)));
        },false,side<0);
      }
      grid(36,3,(u,v)=>{
        vertex(-2.24+4.92*u,lerp(.054,sheer(u)+.11*u**10,v),side*width(u)*(.772+.167*v),0x9aafaa,.47+.42*v);
      },false,side>0);
      for(const [k,r,h,col] of [[1,.041,.005,0x8b512f],[.99,.025,.026,0xbb7743],[1,.023,-.059,rubber]]){
        const line=Array.from({length:35},(_,j)=>{
          const s=j/34;return [-2.24+4.92*s,sheer(s)+h+.11*s**10,side*width(s)*k];
        });
        cord(col,line,r,8);
      }
      for(let i=1;i<=12;i++){
        const u=i/13,x=4.92*u-2.24,t=.015+width(u);
        tube(0x81502d,[x,.095,side*t*.71],[x,sheer(u),side*t*.91],.027,.029,6);
        for(const y of [.238,.388])egg(0x73796d,x,y+.11*u**5,side*(width(u)*(.868+y*.29)+.004),.009,.009,.008,6,4);
      }
    }
    grid(12,8,(u,v)=>vertex(-2.237,-.36+.89*v,(2*u-1)*(.06+.68*sqrt(v)),0x255b62),false);
    box(0x8a4c2d,-2.237,.526,0,.077,.076,1.49);
    for(let i=-6;i<=6;i++){
      const z=i*.104;let u=1;
      while(u>.18&&width(u)*.80<abs(z)+.05)u-=.005;
      const len=4.92*u-.05;
      box([0x9d623a,0xae734a,0xb77f55][(i+6)%3],-2.21+len/2,.104,z,len,.084,.101);
      for(let j=0;j<2;j++)box(0x734629,-1.1+j*1.9,.1462,z+.025*sin(i*3+j),1.1+.22*cos(i+j),.001,.002);
    }
    // Stern and bow seats on stringers, cleats and stowed mooring line.
    for(const x of [-1.61,.99,1.76]){
      let w=x>1.2?.96:1.34;
      for(const s of [-1,1]){
        box(0x704128,x,.27,s*w*.37,.25,.34,.052);
        box(s<0?0xbf8852:0xb07341,x+s*.095,.432,0,.18,.062,w+.04);
        for(const d of [-1,1])egg(alloy,x+s*.11,.465,d*(w*.5-.077),.012,.005,.012,8,4);
      }
    }
    for(const x of [-1.88,1.64])for(const d of [-1,1]){
      const u=(x+2.24)/4.92,z=d*width(u),y=sheer(u)+.05;
      tube(alloy,[x-.105,y+.058,z],[x+.105,y+.058,z],.016);
      for(const s of [-1,1])tube(alloy,[x+s*.04,y-.006,z],[x+s*.051,y+.058,z],.018);
    }
    const coil=Array.from({length:100},(_,i)=>{
      const a=i*.293,r=.046+.00175*i;
      return [1.746+cos(a)*r,.479+.0015*cos(i*3),-.07+sin(a)*r*1.3];
    });
    cord(rope,coil,.018);
    cord(rope,[coil[99],[1.49,.46,.21],[1.40,.48,.46],[1.59,.648,.604],[1.72,.669,.525]],.016);
    // Outboard with inset vents, tiller and propeller.
    box(rubber,-2.34,.15,0,.23,.74,.24);
    tube(alloy,[-2.38,.05,0],[-2.42,-.54,0],.08,.048);
    egg(navy,-2.43,-.53,0,.166,.082,.071);
    for(let i=0;i<3;i++){
      const a=i*tau/3;
      tube(alloy,[-2.57,-.53,0],[-2.565,-.53+.14*cos(a),.14*sin(a)],.042,.026);
    }
    lathe(navy,-2.43,.46,0,[[-.17,.116,.158],[-.108,.223,.188],[-.06,.255,.207],[.026,.26,.208,0,coral],[.049,.26,.21,0,cream],[.077,.261,.209],[.213,.252,.197],[.275,.222,.168],[.306,.142,.118],[.31,.001]],18);
    for(let i=0;i<5;i++)box(rubber,-2.51+i*.041,.608,.204,.021,.073,.012,-.26);
    tube(rubber,[-2.22,.535,.09],[-1.57,.557,.27],.025,.039);
  });
  const gear=part(frame,"Спасательный круг",({cord,tube,vertex,grid})=>{
    // A two-tone life ring, tied through the grab rope at four points.
    const cx=-1.21,cy=.366,cz=.877;
    grid(64,10,(u,v,i,j)=>{
      const a=tau*u,b=tau*v,r=.225+.056*cos(b);
      vertex(cx+r*cos(a),cy+r*sin(a),cz+.059*sin(b)+.046*sin(a),abs(sin(2*a))<.405?cream:0xf05024);
    },true);
    const grab=Array.from({length:49},(_,j)=>{
      const a=j/48*tau,r=.314-.034*cos(4*a);return [cx+r*cos(a),cy+r*sin(a),cz+.046*sin(a)];
    });
    cord(rope,grab,.009);
    for(const d of [-1,1]){
      cord(rope,[[cx+d*.165,.575,.767],[cx+d*.232,.597,.856],[cx+d*.253,.363,.931]],.013);
      tube(cream,[cx+d*.217,.365,.937],[cx+d*.29,.365,.91],.012);
    }
  });
  part(boat,"Кранцы",({lathe,cord,box})=>{
    const width=u=>.855*(.86+.28*u-1.126*u**4), sheer=u=>.465+.22*u**4+.065*(1-u)**3;
    for(const x of [-1.825,1.38]){
      const s=(x+2.24)/4.92,z=width(s)+.08,y=sheer(s);
      cord(rope,[[x-.083,y,.62],[x,y+.06,z-.055],[x+.044,y-.058,z]],.011);
      lathe(cream,x+.04,y-.244,z,[[-.207,.001],[-.173,.044,.044,0,teal],[-.143,.075],[-.104,.08],[.094,.08],[.14,.077],[.172,.046,.046,0,teal],[.206,.032,.032,0,teal],[.207,.001]]);
    }
  });
  const baggage=part(frame,"Снасти",({lathe,cord,box,egg})=>{
    box(teal,0,.3,-.098,.58,.325,.415);
    box(cream,0,.475,-.098,.605,.088,.444);
    for(const x of [-.19,.19])box(alloy,x,.43,.13,.047,.102,.024);
    lathe(alloy,.106,.16,.348,[[0,.124],[.316,.167],[.329,.171],[.326,.152],[.203,.133,.133,0,0x344d55],[.192,.001]]);
    cord(alloy,[[-.019,.43,.35],[.02,.63,.35],[.166,.63,.35],[.240,.43,.35]],.009);
  });
  return {gear,baggage};
}

function sailor(part,boat){
  const coat=0x145568,trim=0x8fb7af,beard=0x685349,sunlit=0xb89d83;
  const body=part(boat,"Рыбак · непромоканец",({lathe,box,egg,cord,tube})=>{
    lathe(coat,0,0,0,[[-.135,.142,.102],[-.113,.204,.156],[-.065,.218,.175],[-.012,.207,.173],[.035,.195,.147],[.065,.213,.173],[.083,.203,.15],[.142,.202,.147],[.193,.216,.144],[.326,.228,.141],[.432,.227,.133],[.479,.215,.115],[.525,.102,.104],[.536,.074,.071]],28,.027);
    lathe(navy,0,.004,0,[[0,.21,.174],[.06,.209,.172],[.062,.20,.16]]);
    box(alloy,0,.038,.169,.075,.056,.018);box(navy,0,.038,.177,.042,.029,.006);
    lathe(skin,0,.47,.02,[[0,.078,.078],[.159,.073,.074]]);
    lathe(0x123743,0,.495,0,[[-.021,.146,.132],[.007,.141,.122],[.064,.116,.108],[.062,.086,.08]]);
    // Quilted lifejacket with reflective patches, piping, zipper and toggles.
    for(const s of [-1,1]){
      lathe(0xd44e1f,s*.113,.06,.055,[[.008,.019,.066],[.021,.088,.138],[.042,.106,.155],[.163,.103,.153],[.192,.102,.15],[.208,.099,.14],[.23,.102,.151],[.322,.108,.149],[.381,.099,.139],[.43,.087,.12,-.029],[.463,.069,.114,-.052],[.48,.015,.088,-.043]],20,.011);
      box(0xa7b1a2,s*.12,.419,.192,.088,.066,.023,0,s*.094);
      box(cream,s*.12,.421,.204,.078,.052,.017,0,s*.094);
      box(0xead8ad,s*.12,.421,.212,.078,.003,.005,0,s*.094);
      box(0x603220,s*.123,.167,.199,.123,.107,.021);
      box(0xde652b,s*.123,.176,.216,.126,.11,.022);
      box(gold,s*.123,.217,.230,.128,.025,.019);
      egg(alloy,s*.123,.209,.241,.008,.008,.006,7,5);
      cord(0xff9a4c,[[s*.03,.111,.185],[s*.028,.292,.183],[s*.043,.435,.17],[s*.09,.506,.125]],.007);
      cord(navy,[[s*.209,.333,.125],[s*.172,.333,.19],[s*.122,.333,.206],[s*.023,.333,.207]],.016,8);
      for(let j=0;j<8;j++)tube(0xe18f55,[s*(.068+j*.014),.132,.228],[s*(.073+j*.014),.132,.228],.0018,.0018,4);
    }
    box(navy,0,.336,.209,.068,.044,.019);box(alloy,0,.337,.22,.034,.026,.006);
    tube(trim,[0,.07,.163],[0,.486,.148],.006);
    // Webbing, collar, recorder, cord, snaps and narrow zipper teeth.
    for(let j=0;j<30;j++)box(j%2?0x5f706e:alloy,(j%2?1:-1)*.003,.095+j*.012,.177-.025*j/30,.009,.005,.006);
    for(const s of [-1,1]){
      cord(0x36575a,[[s*.19,.071,.094],[s*.209,.135,.08],[s*.221,.29,.057],[s*.222,.411,.031]],.004);
      for(const y of [.10,.28])egg(0xb8b295,s*.177,y,.194,.008,.008,.007,7,5);
      cord(0x13232c,[[s*.06,.53,.061],[s*.087,.48,.119],[s*.067,.426,.166],[s*.05,.31,.209]],.0035);
    }
    box(0x14323c,-.109,.291,.215,.068,.108,.023,-.12);
    box(0x376469,-.106,.306,.228,.052,.021,.007,-.12);
    for(let j=0;j<5;j++)box(0x0e1f26,-.111,.25+j*.007,.228,.043,.003,.004,-.12);
    tube(0x162b32,[-.092,.341,.214],[-.086,.393,.189],.006,.004,6);
    box(0xf4a528,-.131,.326,.228,.012,.006,.005);
    // Belt loop for the second prop, visible as the left hand picks it up.
    box(0x34281f,.211,.034,.055,.083,.042,.102);
    box(0xbb8851,.251,.036,.056,.016,.019,.103);
    egg(alloy,.262,.034,.062,.006,.007,.007,6,4);
  });
  const head=part(body,"Рыбак · лицо, борода, вязаная шапка",({lathe,box,egg,cord,tube})=>{
    // Jaw, cheekbones, temples and brow.
    lathe(0xca7f58,0,0,0,[[-.125,.026,.047,.038],[-.109,.072,.077,.022],[-.059,.093,.099,.009],[-.022,.101,.105,.007],[.006,.101,.106,.004],[.027,.099,.099,.008,0x995139],[.054,.104,.113,.003],[.093,.098,.102],[.125,.067,.084],[.139,.001]],28);
    egg(beard,0,.023,-.049,.113,.129,.088,18,12);
    lathe(beard,0,0,.024,[[-.177,.012,.011,.052],[-.151,.055,.04,.042],[-.12,.083,.076,.034],[-.084,.099,.096,.012],[-.057,.095,.092,.007],[-.028,.1,.083,.002],[-.012,.099,.064,.001]],24,.036);
    for(let j=0;j<23;j++){
      const a=(j-11)/11,x=a*.086,t=1-a*a;
      const y=-.077+.038*a*a,z=.061+.071*t;
      tube(j%4===2?sunlit:j%3===0?0x776758:0x514742,[x,y,z],[.86*x,-.108-.056*t+.006*sin(j*12.7),z-.036],.008,.001,5);
    }
    egg(0x74382d,0,-.077,.127,.031,.009,.006);
    for(const s of [-1,1]){
      egg(0xba684d,s*.1,-.001,-.001,.021,.04,.024);
      egg(0x893d2d,s*.112,-.001,.009,.012,.023,.016);
      egg(0xbc6e4e,s*.058,-.012,.084,.037,.023,.02);
      // Narrow sun-squint with a dark iris and a single reflected highlight.
      egg(0x773f32,s*.044,.018,.102,.027,.014,.009);
      egg(0xf4e7ca,s*.043,.018,.105,.023,.010,.008);
      egg(0x193841,s*.044,.016,.112,.009,.009,.005);
      egg(0x14191b,s*.044,.016,.116,.0045,.006,.003,8,6);
      egg(cream,s*.044-.003,.019,.119,.002,.002,.001,6,4);
      egg(0x563d31,s*.046,.036,.104,.034,.009,.01,14,7,s*.18);
      egg(0x7d6555,s*.031,-.055,.124,.044,.017,.021,16,8,-s*.25);
      for(let j=0;j<4;j++)tube(sunlit,[s*.008,-.045-.004*j,.137],[s*.066,-.053-.005*j,.13],.0015,.0003,4);
      cord(0x9c553e,[[s*.061,.004,.102],[s*.075,.005,.092],[s*.086,.001,.074]],.0017,4);
      egg(0x8a7667,s*.096,.006,.028,.013,.05,.027);
    }
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const y=.007*i;
        cord(0x9c533e,[[s*.062,.014+y,.103],[s*.074,.013+y,.093],[s*.082,.009+y,.08]],.0008,4);
      }
      for(let i=0;i<16;i++){
        const f=i/15;
        tube(i%5===0?0xc4a28c:0x5f473d,
          [s*(.095-.025*f),-.016-.051*f,.048+.057*f],
          [s*(.087-.019*f),-.061-.063*f,.063+.041*f],.003,.0005,4);
      }
    }
    egg(0xc98053,0,.003,.109,.019,.045,.018);
    egg(0xd4865e,0,-.024,.129,.024,.019,.022);
    for(const s of [-1,1])egg(0x7d4735,s*.015,-.034,.132,.007,.004,.006,7,5);
    lathe(0xd38523,0,.057,-.003,[[-.009,.109,.129],[.03,.113,.144],[.055,.11,.143],[.09,.103,.132,-.008],[.118,.084,.108,-.016],[.139,.052,.072,-.024],[.148,.001,.001,-.03]],32,.018);
    lathe(gold,0,.054,-.003,[[-.003,.115,.138],[.009,.122,.145],[.056,.12,.146],[.061,.115,.142]],36);
    for(let i=0;i<42;i++){
      const a=i*tau/42;
      tube(i%2===1?0xe59b36:0xffb74a,[.122*sin(a),.062,.145*cos(a)-.003],[.12*sin(a),.11,.146*cos(a)-.003],.0023,.002,4);
    }
    box(navy,0,.085,.143,.049,.044,.008);box(cream,0,.086,.149,.031,.022,.004);
    tube(teal,[-.008,.079,.153],[.008,.094,.153],.003);
  });
  head.position.set(0,.667,.045);
  const arms=[],legs=[];
  for(const s of [-1,1]){
    const sleeve=part(boat,"Куртка · плечо",({lathe})=>{
      lathe(coat,0,0,0,[[-.15,.025],[-.025,.096],[.14,.102],[.37,.104],[.49,.097],[.55,.098,.098,0,trim],[.625,.099,.099,0,trim],[.64,.098],[.75,.089],[.78,.094],[.834,.083],[.912,.088],[1.018,.077],[1.10,.032]],18,.035);
    });
    const forearm=part(boat,"Куртка · рукав",({lathe})=>{
      lathe(coat,0,0,0,[[-.105,.03],[-.058,.073],[.084,.086],[.18,.093],[.215,.084],[.34,.086],[.47,.077],[.57,.08],[.68,.067],[.73,.072],[.8,.061],[.854,.062,.062,0,navy],[.905,.059,.059,0,navy],[.91,.049],[1.01,.044,.044,0,skin]],16,.036);
    });
    const hand=part(boat,"Рукавица · пальцы",({egg,lathe})=>{
      egg(0x523e30,-s*.009,0,0,.053,.072,.055);
      for(let i=0;i<4;i++)egg(0x966243,s*.016,.039-i*.026,.034,.04,.016,.029,10,6);
      egg(0xb2794b,-s*.033,.008,.052,.019,.048,.021,10,7,s*.37);
      lathe(0x543a24,0,-.068,0,[[0,.05],[.026,.049]],12);
    });
    arms.push({s,sleeve,forearm,hand});
    const thigh=part(boat,"Штаны · складки",({lathe})=>{
      lathe(0x243d47,0,0,0,[[-.12,.048],[.04,.108],[.18,.109],[.53,.098],[.61,.096],[.71,.102],[.817,.086],[.95,.098],[1.1,.061]],16,.034);
    });
    const boot=part(boat,"Сапог · голенище",({lathe})=>{
      lathe(0x223b47,0,0,0,[[-.098,.037],[-.03,.087],[.094,.095],[.158,.081],[.24,.087],[.28,.086,.086,0,0x4c5649],[.33,.092,.092,0,0x526555],[.35,.088,.088,0,rubber],[.74,.079,.079,0,rubber],[.99,.073,.073,0,rubber],[1.1,.06,.06,0,rubber]],16,.021);
    });
    const foot=part(boat,"Сапог · подошва",({egg})=>{
      egg(rubber,0,0,.048,.091,.075,.154);
      egg(0x383329,0,-.049,.055,.095,.028,.158);
    });
    foot.position.set(.225*s,.217,-.344+.111*s);foot.rotation.y=s*.21;
    legs.push({s,thigh,boot,foot});
  }
  const eyelids=part(head,"Веки",({egg})=>{
    for(const s of [-1,1])egg(0xad654c,s*.044,0,.116,.024,.014,.006,10,6);
  });
  eyelids.position.y=.019;
  return {body,head,arms,legs,eyelids};
}

// Rod and line are two persistent, bendable sweeps. The line flies as a
// slack parabola during the cast, then straightens under the catch's weight.
function strand(T,parent,name,rod){
  const n=rod?28:24,m=rod?8:5,geo=new T.BufferGeometry(),index=[],colors=[];
  const pos=new T.BufferAttribute(new Float32Array((n+1)*m*3),3).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<=n;i++){
    const c=new T.Color(!rod?0xc2e9df:i===n||i%5===0?gold:i%5===1?0x781f14:0x1c2325);
    for(let j=0;j<m;j++){
      colors.push(c.r,c.g,c.b);
      if(!i)continue;
      const k=(i-1)*m+j,l=(i-1)*m+(j+1)%m;
      index.push(k,l,k+m,l,l+m,k+m);
    }
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));geo.setAttribute("position",pos);geo.setIndex(index);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.name=name;mesh.frustumCulled=false;parent.add(mesh);
  const tangent=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),k=new T.Vector3();
  return (a,b,c)=>{
    for(let i=0;i<=n;i++){
      const t=i/n,w=1-t,r=rod?.016-.0105*t:.0036;
      tangent.subVectors(b,a).multiplyScalar(w).addScaledVector(k.subVectors(c,b),t).normalize();
      k.set(1,0,0);if(abs(tangent.x)>.96)k.set(0,1,0);
      u.crossVectors(tangent,k).normalize();v.crossVectors(u,tangent);
      k.copy(a).multiplyScalar(w*w).addScaledVector(b,2*t*w).addScaledVector(c,t*t);
      for(let j=0;j<m;j++){
        const f=r*sin(tau*j/m),g=r*cos(tau*j/m);
        pos.setXYZ(i*m+j,k.x+u.x*f+v.x*g,k.y+u.y*f+v.y*g,k.z+u.z*f+v.z*g);
      }
    }
    pos.needsUpdate=true;
  };
}


// Work in the same metre-space as the deck pose. The two halves are cut
// from the actual rendered fittings and lapstrakes, not a replacement boat.
const SEAM=1.10, STEP_BACK=.81, RING_Z=1.47;
function fracture(y,z){return SEAM+.116*sin(25*y+8*z)+.072*sin(34*z-5*y)+.063*z;}
function splitPart(T,source,pose,side,dest,pivot){
  const g=source.geometry,{position:p,normal:n,color:c,grain:f}=g.attributes;
  const s=pose.scale,o=pose.position,dist=new Float32Array(p.count);
  const old=new Int32Array(p.count).fill(-1);
  const pos=[],nor=[],col=[],fib=[],idx=[],tri=g.index.array;
  for(let i=0;i<p.count;i++)
    dist[i]=side*(o.x+s.x*p.getX(i)-fracture(o.y+s.y*p.getY(i),o.z+s.z*p.getZ(i)));
  function append(i,j=i,t=0){
    if(i===j&&old[i]!==-1)return old[i];
    const k=fib.length;
    if(i===j)old[i]=k;
    for(let a=0;a<3;a++){
      pos.push(lerp(p.array[i*3+a],p.array[j*3+a],t));
      nor.push(lerp(n.array[i*3+a],n.array[j*3+a],t));
      col.push(lerp(c.array[i*3+a],c.array[j*3+a],t));
    }
    fib.push(lerp(f.getX(i),f.getX(j),t));
    return k;
  }
  const polygon=[];
  for(let t=0;t<tri.length;t+=3){
    polygon.length=0;
    for(let a=0;a<3;a++){
      const i=tri[t+a],j=tri[t+(a+1)%3],u=dist[i],v=dist[j];
      if(u>=0)polygon.push(append(i));
      if((u>=0)!==(v>=0))polygon.push(append(i,j,u/(u-v)));
    }
    for(let j=2;j<polygon.length;j++)idx.push(polygon[0],polygon[j-1],polygon[j]);
  }
  if(!idx.length)return;
  const cut=new T.BufferGeometry();
  for(const [key,array,size] of [["position",pos,3],["normal",nor,3],["color",col,3],["grain",fib,1]])
    cut.setAttribute(key,new T.Float32BufferAttribute(array,size));
  cut.setIndex(idx);
  const obj=new T.Mesh(cut,source.material);
  obj.name=source.name+" · излом";
  obj.position.copy(o);obj.position.x-=pivot;
  obj.scale.copy(s);dest.add(obj);
}

// Prepared once during the cast; no mesh generation or physics allocations
// on impact. Evaluating the trajectories by age also works for skipped frames.
function makeWreck(T,boat,part,hull,board,baggage){
  const halves=[],root=new T.Group();root.name="Ласточка · разлом";boat.add(root);
  root.visible=false;
  for(const side of [-1,1]){
    const half=new T.Group(),pivot=SEAM+side*1.45;
    half.name=side<0?"Корма":"Нос";root.add(half);
    halves.push({side,half,pivot});
    for(const m of hull.children)splitPart(T,m,hull,side,half,pivot);
    splitPart(T,board,board,side,half,pivot);
    splitPart(T,baggage,baggage,side,half,pivot);
    part(half,"Щепа на сгибе шпангоута",({tube,box,cord})=>{
      // Exposed pale end-grain and splintered ribs in the torn opening.
      for(let i=-6;i<=6;i++){
        const z=.10+i*.166,x=fracture(.11,z)-pivot;
        box(0x9d623a,x+side*.084,.112,z,.185,.078,.154);
        tube(0xe7b278,[x+side*.112,.134,z],[x-side*(.13+.092*sin(23*i)),.14+.086*sin(i),z+.04],.045,.002,5);
      }
      for(let i=0;i<12;i++){
        const z=.27+(i-5.5)*.084,x=fracture(DECK,z)-pivot;
        tube(i%3?0xbf8852:0x81502d,[x+side*.125,.493,z],[x-side*(.11+.105*cos(i*13.7)),.49-.13*abs(sin(i*17)),z-.044],.036,.002,5);
      }
      for(const q of [-1,1]){
        const edge=[[-.334,.13],[-.21,.89],[.025,1.108],[.28,1.235],[.475,1.29]]
          .map(([y,r])=>[fracture(y,.10+q*r)-pivot+side*.07,y,.10+q*r]);
        cord(0x81502d,edge,.055,6);
        for(let i=1;i<=4;i++){
          const [x,y,z]=edge[i];
          tube(0xe0ab68,[x,y,z],[x-side*(.15+.14*sin(i*7+q)),y+.06*cos(i*4),z+q*.027],.043,.004,5);
        }
      }
    });
  }
  const palette=[0xae734a,0xe1b177,0x8b512f,0x347775,0xe2e0c4],block=new T.BoxGeometry(1,1,1);
  const chips=new T.InstancedMesh(block,new T.MeshStandardMaterial({roughness:.84}),32);
  chips.name="Доски и щепки";chips.frustumCulled=false;
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(chips);
  for(let i=0;i<chips.count;i++)chips.setColorAt(i,new T.Color(palette[i%5]));
  const pose=new T.Object3D();
  function breakApart(u,keel,mass){
    root.visible=u>=0;
    if(!root.visible)return;
    const shove=(.76+min(1.37,keel))*(1-exp(-5*u)),sink=smooth(.92,3.75,u);
    for(const {side,half,pivot} of halves){
      const drop=smooth(0,.25,u),jolt=sin(u*9)*exp(-2.6*u);
      const tip=.52*drop+.292*jolt+.243*smooth(.38,1.9,u);
      half.position.set(pivot+side*(shove+.18*u),
        -.22*drop-.175*jolt+.083*sin(4*u+side)*drop-sink*(side>0?3.01:3.83),
        side*.17*drop+.25*sin(u*1.12));
      half.rotation.set(side*(.15*drop+.11*jolt+.64*sink),side*(.13*drop+.105*u),
        side*(tip+(side>0?.09:-.07)*drop),"YXZ");
    }
    const drift=1-exp(-1.95*u);
    for(let i=0;i<chips.count;i++){
      const angle=i*2.399963,dx=cos(angle),dz=sin(angle);
      const thrust=2.35+1.66*mass+.82*sin(i*38.22);
      const air=DECK+u*(thrust-4.905*u);
      const contact=clamp(-air*8),floatY=.035+.054*sin(u*4+angle)-sink*(.82+.44*dx);
      const span=.29+drift*(1.16+.338*thrust+dx*.49);
      pose.position.set(SEAM+span*dx,air>0?max(air,floatY):floatY,.14+dz*(span+.51));
      pose.rotation.set((1-contact)*u*dx*9+.12*sin(u*3+angle),angle+u*.47,
        (1-contact)*u*dz*6+.14*cos(2*u+angle));
      const plank=i<9;
      pose.scale.set(plank?.56+.22*dx:.19+.112*dz,plank?.046:.018,plank?.101:.031);
      pose.updateMatrix();chips.setMatrixAt(i,pose.matrix);
    }
    chips.instanceMatrix.needsUpdate=true;
  }
  return breakApart;
}

function rig(T,scene){
  const boat=new T.Group(),part=workshop(T);boat.name="Ласточка · рыбак";scene.add(boat);
  const hull=new T.Group();hull.name="Киль и борт";boat.add(hull);
  const {gear,baggage}=skiff(part,hull,boat);
  const board=part(boat,"Мокрый рабочий настил",({box,tube,egg,cord})=>{
    box(0x3b3932,0,-.048,0,1,.066,1);
    for(let i=0;i<12;i++){
      const z=(i-5.5)/12;
      box([0x8b512f,0x9d623a,0xae734a,0xb77f55,0xae734a][i%5],0,-.017,z,.996,.034,.081);
      for(let j=0;j<4;j++){
        const x=-.39+((j*631+i*91)%807)/1000;
        const w=.027+.008*sin(j*3.83-i);
        tube(0x684027,[x,.0005,z-.009],[x+w,.0005,z-.009+.003*cos(i*j)],.0008,.0001,4);
      }
      for(const x of [-.475,.475])egg(0x4c5856,x,.0005,z,.003,.002,.006,6,4);
    }
    for(const side of [-1,1]){
      box(0x2f4c4e,side*.498,-.019,0,.009,.046,1.012);
      box(0x9eafa7,0,-.029,side*.501,.998,.051,.012);
      for(const end of [-1,1])box(0x3d5250,side*.43,-.222,end*.431,.027,.326,.044);
    }
    // Slightly inset rubber anti-slip runner, scalloped at both ends.
    box(0x254e52,-.155,.003,0,.58,.006,.611);
    for(let i=0;i<31;i++)
      box(0x355f62,-.155,.006,(i-15)*.019,.56-.028*Math.pow(i/15-1,6),.002,.011);
  });
  const shadowMesh=new T.PlaneGeometry(2,2);
  const shadeMaterial=new T.ShaderMaterial({
    vertexShader:`varying vec2 vShade;void main(){vShade=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vShade;uniform float density;void main(){float a=clamp(1.-dot(vShade,vShade),0.,1.);gl_FragColor=vec4(.015,.033,.035,density*a*a);}`,
    uniforms:{density:{value:0}},transparent:true,depthWrite:false
  });
  const shade=new T.Mesh(shadowMesh,shadeMaterial);shade.name='Контактная тень';shade.rotation.x=-PI/2;shade.renderOrder=1;boat.add(shade);
  // A single 5.7 m workboat, even for the largest whale shark. Only the
  // removable mat changes its span for an ordinary, lengthwise catch.
  hull.scale.set(1.16,1,1.60);
  hull.position.set(.76,0,.10);
  const crew=new T.Group();crew.name="Рыбак и снасти";boat.add(crew);
  const ringCentre=new T.Vector3(-1.21,.366,.877),offset=new T.Vector3();
  let wreck=null;
  function fit(profile){
    const {nose,tail,deckZ,reach,overhang=0,heavy}=profile;
    const right=heavy?2.54:nose+tail-.12,left=heavy?-.34:-.56-overhang;
    gear.rotation.set(0,0,0);gear.position.set(.76-1.21*.16,0,RING_Z-.877);
    baggage.position.set(heavy?2.65:-.54,0,-.36);
    board.position.set((right+left)/2,DECK-.007,heavy?.27:deckZ);
    board.scale.set(min(3.72,right-left+.07),1,heavy?1.008:min(1.55,reach));
    shade.position.set(heavy?SEAM:nose-.32,DECK+.004,heavy?.27:deckZ);
    shade.scale.set(heavy?min(1.42,.4+profile.keel):min(nose+tail-.52,1.8),heavy?.49:min(.47,reach*.46),1);
    hull.visible=board.visible=shade.visible=baggage.visible=true;
    if(heavy)wreck??=makeWreck(T,boat,part,hull,board,baggage);
    wreck?.(-1,0,0);
  }
  function loadShift(t,p){
    if(!p.heavy){
      crew.position.set(0,0,0);crew.rotation.set(0,0,0);
      return;
    }
    const u=max(0,t-LANDED),pull=smooth(1.27,3.94,t);
    const hop=clamp(u/.90),away=smooth(0,.86,u),swim=smooth(.81,1.19,u);
    const drop=smooth(.47,.96,u),rock=sin(u*4.3)*swim;
    const x=-STEP_BACK*pull*min(1.56,.70+.55*p.keel)-1.03*away;
    const z=2.36*away+.15*swim;
    crew.position.set(x,2.38*hop*(1-hop)-1.15*drop+.067*rock,z);
    crew.rotation.set(-.41*sin(hop*PI)+.082*rock,.56*pull-.65*away,.26*sin(PI*hop)-.039*rock,"YXZ");
    const intact=t<LANDED;
    hull.visible=board.visible=shade.visible=baggage.visible=intact;
    wreck(t-LANDED,p.keel,p.mass);
    if(intact)return;
    // The ring drifts clear of the gunwale and supports the fisherman.
    const free=smooth(0,.86,u);
    gear.rotation.set(1.48*free+.075*rock,.27*free,.069*sin(3*u)*free);
    offset.copy(ringCentre).applyQuaternion(gear.quaternion);
    gear.position.set(lerp(.76-1.21*1.16,x,free),lerp(.366,.05,free)+.064*rock,
      lerp(RING_Z,z-.17,free)).sub(offset);
  }
  const {body,head,arms,legs,eyelids}=sailor(part,crew);
  const [angler,off]=arms;
  part(angler.hand,"Пробковая рукоять и катушка",({lathe,tube,egg})=>{
    lathe(0xab713a,0,0,0,[[-.31,.003],[-.302,.031],[-.263,.031,.031,0,rubber],[-.256,.028],[-.07,.024],[-.059,.027,.027,0,alloy],[.078,.023],[.085,.026,.026,0,alloy],[.104,.024],[.212,.021],[.235,.015]]);
    tube(alloy,[0,-.076,0],[.008,-.087,.078],.013);
    egg(navy,.008,-.087,.078,.044,.053,.049);
    tube(gold,[.008,-.058,.077],[.008,.017,.077],.043,.033,14);
    tube(alloy,[.008,.017,.077],[.008,.023,.077],.043,.043,14);
    egg(alloy,.008,.023,.077,.04,.008,.04);
  });
  const crank=part(angler.hand,"Ручка катушки",({tube,egg})=>{
    tube(alloy,[0,0,0],[.068,0,0],.008);
    tube(alloy,[.068,0,0],[.076,.049,0],.007);
    tube(rubber,[.076,.049,0],[.119,.049,0],.013);
    egg(rubber,.119,.049,0,.012,.013,.014);
  });
  crank.position.set(.008,-.087,.078);
  // Simple stage prop carried at the belt, dark oak and brushed tin.
  const prop=part(crew,"Кухонная утварь",({lathe,box,egg})=>{
    lathe(0x704128,0,0,0,[[-.12,.001],[-.115,.033],[-.103,.035,.035,0,alloy],[-.092,.028],[.08,.026],[.111,.031],[.122,.033,.033,0,alloy],[.14,.02]],12);
    box(0x809397,0,.23,.01,.033,.20,.033);
    box(0x9faeae,0,.335,.066,.024,.255,.144,.01);
    box(0xd1d8cd,0,.335,.137,.019,.255,.016);
    box(0x5b737a,0,.336,-.005,.025,.25,.023);
    for(const s of [-1,1])egg(0x49656d,s*.012,.43,.033,.0017,.009,.009,8,5);
  });
  const cork=part(crew,"Поплавок",({lathe})=>{
    lathe(cream,0,0,0,[[-.112,.004],[-.073,.004],[-.052,.022],[-.018,.036],[.006,.037],[.009,.038,.038,0,coral],[.04,.029,.029,0,coral],[.062,.008,.008,0,gold],[.102,.005,.005,0,gold],[.104,.001]],12);
  });
  // A single wet spray batch, no billboard stars, one upload per visible frame.
  const spray=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    color:0xc0f4fa,transparent:true,opacity:.72,depthWrite:false
  }),84);
  spray.frustumCulled=false;spray.name="Вода с улова";
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);boat.add(spray);
  const splashPose=new T.Object3D(),sprayOrigin=new T.Vector3();
  function droplets(t,p,where){
    let count=0;
    function burst(stamp,n,source,y,span,power,pulse){
      if(t<stamp||t>stamp+.86)return;
      for(let i=0;i<n;i++){
        const r=i*2.399963+stamp,age=t-stamp-((i*37)%31)/31*pulse;
        if(age<0||age>.57)continue;
        const speed=power*(.62+.32*sin(i*13.871));
        const z=source.z+span*.21*cos(2*r)+age*speed*cos(r),
          x=source.x+span*sin(r)+age*speed*sin(r),
          h=y+age*(speed+.48)-4.91*age*age;
        if(h<.04||(!p.heavy&&z<=p.deckZ+p.reach*.5&&h<DECK))continue;
        const sz=(.0057+.0037*cos(i*3.78))*(1-age/.66);
        splashPose.position.set(x,h,z);
        splashPose.rotation.set(.49*sin(r),0,-.62*cos(r));
        splashPose.scale.set(sz,sz*(1.6+abs(9.82*age-speed)*.8),sz);
        splashPose.updateMatrix();spray.setMatrixAt(count++,splashPose.matrix);
      }
    }
    sprayOrigin.set(p.heavy?SEAM:p.nose*.60,.08,p.heavy?1.81:p.deckZ+p.reach*.5+.66);
    burst(3.08,49,sprayOrigin,.16,.74,2.06,.23);
    sprayOrigin.z-=.47;
    burst(3.73,21,sprayOrigin,.94,.63,.42,.36);
    if(p.heavy){
      sprayOrigin.z=.25;
      burst(LANDED,68,sprayOrigin,DECK+.058,1.14,3.37,.15);
      sprayOrigin.set(crew.position.x,.1,2.32);
      burst(LANDED+.76,35,sprayOrigin,.14,.56,2.33,.11);
    }else{
      sprayOrigin.z=p.deckZ;sprayOrigin.x=p.nose*.81;
      burst(4.86,27,sprayOrigin,DECK+.048,.56,1.13,.13);
      burst(FIRST,12,where,where.y,.13,.87,.047);
      burst(FATAL,9,where,where.y,.105,.63,.052);
    }
    spray.visible=!!count;spray.count=count;
    if(count)spray.instanceMatrix.needsUpdate=true;
  }
  const rod=strand(T,crew,"Удилище",true),line=strand(T,crew,"Леска",false);
  const v=()=>new T.Vector3(),up=new T.Vector3(0,1,0);
  const a=v(),b=v(),d=v(),e=v(),joint=v(),pole=v(),shoulder=v(),hand=v(),tip=v(),curve=v(),end=v(),aim=v(),normal=v(),start=v();
  // Analytic two-bone chains keep the boots planted and hands on the moving
  // handles, including the off hand turning the reel in three dimensions.
  function segment(node,from,to){
    const axis=d.subVectors(to,from),l=axis.length();
    node.position.copy(from);node.scale.y=max(l,.001);node.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  function limb(upper,lower,from,to,l1,l2){
    const l=max(.001,a.subVectors(to,from).length());a.divideScalar(l);
    const h=clamp((l*l+l1*l1-l2*l2)/(2*l),0,l);
    pole.addScaledVector(a,-a.dot(pole)).normalize();
    joint.copy(from).addScaledVector(a,h).addScaledVector(pole,sqrt(max(.00025,l1*l1-h*h)));
    segment(upper,from,joint);segment(lower,joint,to);
  }
  const crewInverse=new T.Quaternion(),wristQ=new T.Quaternion(),restQ=new T.Quaternion(),swingQ=new T.Quaternion();
  const orientation=new T.Quaternion().setFromAxisAngle(up,-.89);
  const hold=v(),catchSpot=v(),handle=v();
  const rest=new T.Euler(-2.83,.17,.26,"YXZ");
  restQ.setFromEuler(rest);
  function animate(t,attach,spot,bob,profile){
    loadShift(t,profile);
    const heavy=profile.heavy,flinch=heavy?sin(PI*clamp((t-LANDED)/.91)):0;
    const afloat=heavy?smooth(LANDED+.6,LANDED+.97,t):0;
    const mass=profile.mass,wind=smooth(.08,.49,t)-smooth(.49,.82,t),cast=smooth(.42,.88,t);
    const pull=smooth(1.24,1.68,t)-smooth(4.25,4.92,t);
    const over=smooth(3.22,4.38,t),land=smooth(4.25,5.04,t);
    const strain=sin((t-1.48)*6.05),reel=smooth(1.42,1.74,t)-smooth(3.38,3.82,t);
    const sheave=smooth(3.53,4.23,t)-smooth(4.43,4.94,t),pick=heavy?0:smooth(4.69,5.24,t);
    const raise=heavy?0:smooth(5.18,5.93,t),settle=heavy?0:smooth(7.52,8.39,t);
    const dip=(c,begin,end)=>smooth(c-begin,c,t)-smooth(c+.058,c+end,t);
    const handBeat=heavy?0:dip(FIRST,.304,.55)+dip(FATAL,.32,.78);
    const drive=heavy?0:dip(FIRST,.39,.67)+dip(FATAL,.415,.80);
    const second=heavy?0:smooth(6.45,6.95,t)-smooth(6.95,7.35,t);
    const lunge=(.102+.033*mass)*pull*strain*reel;
    const load=(.105+.048*mass)*pull;
    const close=land-settle,upstroke=raise-settle;
    const braced=.034*sin(t*3.6)+.013*sin(t*1.33);
    const lean=.06+.115*cast-.183*wind+lunge-load+.19*sheave+
      .177*close-.167*upstroke+.339*drive-.087*second;
    const crouch=clamp(1.2-spot.y,0,.45);
    body.position.set(-.047+.039*strain*reel+.126*drive-.049*second-.05*over+.058*land,
      1.024-.066*pull-.026*close-(.056+.24*crouch)*drive+.016*reel*strain+.007*sin(4*t),
      -.357-.026*pull+.034*close+.083*drive);
    body.rotation.set(lean-bob*.37,-.117+.112*pull+.151*wind-.209*drive+.136*second+.094*sheave,
      .047*reel*strain+.11*upstroke-.226*drive-.085*sheave+braced*.41,"YXZ");
    head.rotation.set(.166+.179*cast-.098*over+.141*close+.027*sin(t*4.9)-lean*.66+.065*drive,
      .095-.134*wind+.042*sin(t*2.1)+.17*over-.193*land+.12*drive,-.041*strain+.061*drive,"YXZ");
    if(heavy){
      body.rotation.x-=.34*flinch+.21*afloat;head.rotation.x-=.36*flinch+.15*afloat;
      head.rotation.y+=.22*smooth(1.7,4,t);
    }
    const blink=(c)=>1-smooth(.011,.072,abs(t-c));
    const closeEye=max(blink(.44),blink(2.06),blink(3.99),blink(FIRST-.01),blink(FATAL+.02));
    eyelids.visible=closeEye>.001;eyelids.scale.y=max(.001,closeEye);
    eyelids.position.y=.019+.014*(1-closeEye);
    for(const l of legs){
      shoulder.set(l.s*.104,-.045,0).applyQuaternion(body.quaternion).add(body.position);
      pole.set(l.s*.42,0,.86);
      limb(l.thigh,l.boot,shoulder,l.foot.position,.418,.412);
    }
    // The left wrist, reel, curved shaft and tip all share one transform.
    const grip=angler.hand;
    grip.position.set(-.237-.087*wind-.054*pull-.136*over-.081*land,
      1.261+.335*wind+.171*pull+.071*reel*strain+.134*over-.345*land-.077*drive,
      .105-.275*wind+.188*cast-.131*pull-.077*over-.288*land+.065*reel*cos(t*6)+.18*drive);
    const sweep=.46-1.14*wind+.858*cast-.25*pull-.759*over-.105*reel*strain+.167*land;
    grip.rotation.set(sweep,-.087+.15*pull-.935*land,.039+.07*wind+.18*over+.41*land,"YXZ");
    crank.rotation.x=-16.9*clamp(t-1.38,0,2.51);
    // The free hand cranks, gathers the line and returns to the belt.
    hand.set(.108,.049,0).applyQuaternion(crank.quaternion).add(crank.position)
      .applyQuaternion(grip.quaternion).add(grip.position);
    hold.set(.31,.99+.33*sheave,.199+.148*sheave);
    hand.lerp(hold,sheave);
    b.set(.244,.032,.065).applyQuaternion(body.quaternion).add(body.position);
    hand.lerp(b,pick);
    e.set(.428+.015*sin(8*t)+.041*second,1.798+.059*second,-.122+.035*cos(5.9*t));
    hand.lerp(e,upstroke);
    // The broad torso and the elbow follow the wrist, with a short recoil.
    catchSpot.copy(spot);
    handle.set(-.193,-.943,.265).normalize();
    e.copy(catchSpot).addScaledVector(handle,-.413);
    hand.lerp(e,handBeat);
    hand.lerp(b,settle);
    if(heavy){
      hand.lerp(e.set(.57,1.89,.047),flinch);
      hand.lerp(e.set(.34,1.08+.046*sin(4*t),.21),afloat);
      grip.position.y+=.23*flinch;grip.rotation.x+=.38*flinch;
    }
    off.hand.position.copy(hand);
    prop.position.copy(b).lerp(hand,pick);
    wristQ.setFromEuler(rest.set(.068-.29*second,-.76,-.38-.14*second,"YXZ"));
    swingQ.setFromUnitVectors(up,handle).multiply(orientation);
    prop.quaternion.copy(restQ).slerp(wristQ,upstroke).slerp(swingQ,handBeat);
    off.hand.quaternion.copy(grip.quaternion).slerp(prop.quaternion,pick);
    for(const l of arms){
      shoulder.set(l.s*.213,.425,.009).applyQuaternion(body.quaternion).add(body.position);
      pole.set(l.s*.67,-.96,-.13);
      limb(l.sleeve,l.forearm,shoulder,l.hand.position,.334,.326);
    }
    a.copy(up).applyQuaternion(grip.quaternion);
    start.copy(grip.position).addScaledVector(a,.215);
    curve.copy(start).addScaledVector(a,1.01);
    tip.copy(start).addScaledVector(a,1.949-.30*pull);
    tip.x+=.103*cast+.147*over;
    tip.y-=.055+(.294+.182*mass)*pull+.10*over+.054*reel*cos(5.9*t);
    tip.z+=.064+.277*over+.17*pull;
    // A stronger curvature as the catch breaks the water, spring-back at
    // the rail. Oscillation decays before the line is wound back in.
    const elastic=t<4.65?0:sin((t-4.65)*18.4)*exp(-4.3*(t-4.65));
    tip.y+=.112*elastic;
    curve.y+=.189*pull;
    rod(start,curve,tip);
    const throwLine=smooth(.41,CATCH,t)-smooth(4.76,5.38,t);
    end.copy(tip);end.y-=.64+.099*sin(5*t);end.x+=.095*cos(4.9*t);end.z+=.15*wind;
    if(heavy){
      // Transform the line attachment into the moving crew frame, then let
      // the line go slack as the fish carries its own momentum over the rail.
      offset.copy(attach).sub(crew.position).applyQuaternion(crewInverse.copy(crew.quaternion).invert());
      end.lerp(offset,smooth(.41,CATCH,t)-smooth(3.95,4.50,t));
    }else end.lerp(attach,throwLine);
    curve.lerpVectors(tip,end,.5);
    curve.y-=.154+.63*wind-.138*pull;
    curve.z+=.42*sin(PI*throwLine)+.048*wind;
    line(tip,curve,end);
    cork.position.copy(end).lerp(curve,min(.68,.157/max(.001,end.distanceTo(curve))));
    cork.quaternion.setFromUnitVectors(up,a.subVectors(curve,end).normalize());
    shadeMaterial.uniforms.density.value=.78*smooth(4.46,4.95,t)*(1-smooth(7.88,8.37,t));
    droplets(t,profile,spot);
  }
  return {boat,animate,fit};
}

const CATCH=1.32,BOARD=3.80,LANDED=4.91,FIRST=6.34,FATAL=7.33,END=9.60,DECK=.534,FREE=5.56,SUNK=8.70;
// These are the actual visual bounds, not the intentionally shorter arcade
// bite range. The ray can lie flat, the sailfish tows by its jaw rather
// than the bill. The widest catches land across the fixed-size hull.
const profiles=[
  // mouth, tail, bank, keel, crown, z across plank, plank width, hull breadth, mass, overhang
  [.84,1.01,-1.24,.238,.218,.294,.91,1.42,.15],
  [.94,1.17,-1.24,.214,.175,.322,.95,1.46,.17],
  [.87,1.12,-.04,.361,.436,.359,1.00,1.67,.25],
  [.89,.99,-1.26,.216,.182,.367,1.10,1.72,.22],
  [1.69,1.76,-.16,.275,.154,.398,1.12,1.85,.49],
  [.82,1.66,-.02,.121,.166,.716,1.61,2.48,.33],
  [1.10,1.16,-1.2,.277,.249,.294,.91,1.53,.23],
  [.74,.83,-.40,.357,.288,.302,.91,1.42,.16],
  [2,2.73,-.12,.498,.259,.46,1.21,2.12,.70],
  [4.37,5.47,-.053,.88,.44,1.08,2.54,4.03,1],
  [.86,1.6,-.13,.21,.171,.336,.95,1.57,.36,.56],
  [1.125,1.125,-1.39,.102,.097,.30,.96,1.42,.075],
  [.145,.165,-1.44,.045,.064,.24,.76,1.42,.006]
].map(([nose,tail,bank,keel,crown,deckZ,reach,beam,mass,overhang],id)=>{
  const k=fishRigScale(id);
  return {nose:nose*k,tail:tail*k,bank,keel:keel*k,crown:crown*k,deckZ,reach,beam,mass:mass*k**3,overhang:overhang===undefined?undefined:overhang*k};
});

// The host sends one decision for the entire catch: peers can receive the
// growth samples at slightly different times, especially on a slow link.
function growth(scale){return Number.isFinite(scale)?clamp(scale,1,3):1;}
export function breaksSkiff(id, scale=1){
  const p=profiles[id]??profiles[0], s=growth(scale);
  // The bill of a sailfish and the thin tail of a ray are not payload.
  return (p.nose+p.tail)*s>=3.35 || p.mass*s**3>=.465;
}

function loadProfile(id,s,heavy){
  const base=profiles[id]??profiles[0];
  return {...base,heavy,scale:s,nose:base.nose*s,tail:base.tail*s,
    keel:base.keel*s,crown:base.crown*s,overhang:(base.overhang??0)*s,
    mass:min(1,base.mass*s**3),reach:base.reach*s,deckZ:min(.70,base.deckZ*s)};
}
function positionOf(t){return t?.position??t?.pos??t?.p??t;}
function readPosition(p,v){
  const q=positionOf(p);if(!q)return false;
  if(Array.isArray(q)||ArrayBuffer.isView(q))v.fromArray(q);else v.copy(q);
  return Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);
}

export function makeFisher(T,scene,reef){
  const v=()=>new T.Vector3(),origin=v(),anchor=v(),at=v(),capture=v(),local=v(),spot=v(),focus=v(),placed=v(),fore=v();
  const axisX=v(),axisZ=v(),socket=v(),view=v(),shot=v(),inv=new T.Quaternion();
  const poseQ=new T.Quaternion(),localQ=new T.Quaternion(),localE=new T.Euler(0,0,0,"YXZ");
  let model=null,active=false,elapsed=0,begin=0,bearing=0,profile=profiles[0],phase="idle",species=-1;
  let broken=false,held=false,strikes=0,released=false,caught=false,oldYaw=0,oldPitch=0,oldRoll=0,fishYaw=0,fishPitch=0,fishRoll=0;
  const sea=(x,z,t)=>reef.surface?.(x,z,t??elapsed)??0;
  const ground=(x,z)=>reef.height?.(x,z)??-100;
  function transform(out,x,y,z){
    return out.copy(anchor).addScaledVector(axisX,x).addScaledVector(axisZ,z).setY(y);
  }
  function start(position,seed=1,time=0){
    if(!readPosition(position,origin))return false;
    model??=rig(T,scene);
    const {boat}=model;
    begin=Number.isFinite(time)?time:0;elapsed=0;
    broken=held=released=caught=false;strikes=0;species=-1;profile=profiles[0];
    // Prefer the same seeded heading on both peers. Avoid island shores.
    const yaw=((Math.imul((Number(seed)||0)|0,2654435761)>>>0)/4294967296)*tau;
    let best=-Infinity,angle=yaw;
    for(let i=0;i<12;i++){
      const r=yaw+i*2.39996323,c=cos(r),s=sin(r);
      let wet=100;
      for(const [x,z] of [[-2,-2.7],[0,-2.7],[SEAM,-2.94],[SEAM,-2.43],[2,-2.7],[0,-1.3],[.85,-.67],[1.82,-.46],[3.8,.32]]){
        wet=min(wet,-ground(origin.x+x*c+z*s,origin.z-x*s+z*c));
      }
      if(wet>best){best=wet;angle=r;}
      if(wet>2.55)break;
    }
    bearing=angle;
    axisX.set(cos(bearing),0,-sin(bearing));axisZ.set(sin(bearing),0,cos(bearing));
    anchor.copy(origin).addScaledVector(axisZ,-2.68);
    anchor.y=sea(anchor.x,anchor.z,begin);
    at.copy(origin);focus.copy(origin);placed.copy(origin);
    boat.position.copy(anchor);boat.rotation.set(0,bearing,0,"YXZ");boat.visible=active=true;
    phase="cast";return true;
  }
  function clear(){
    if(model)model.boat.visible=false;
    active=held=false;phase="idle";
  }
  function update(dt,time,opts={}){
    if(!active)return false;
    const {target,alive=true,onLift,onStrike,onBreak,onRelease}=opts;
    if(!released&&(alive===false||!readPosition(target,at))){
      const release=held&&!released;clear();
      if(release){released=true;onRelease?.({landed:false,broken});}
      return false;
    }
    const t=elapsed=Number.isFinite(time)?max(elapsed,time-begin):elapsed+max(dt,0);
    const {boat}=model;
    if(!caught){
      const id=target?.species??opts.species??0;
      const scale=growth(target?.scale);
      const heavy=typeof opts.breakHull==="boolean"?opts.breakHull:breaksSkiff(id,scale);
      if(id!==species||scale!==profile.scale||heavy!==profile.heavy){
        profile=loadProfile(id,scale,heavy);species=id;model.fit(profile);
      }
      capture.copy(at);oldYaw=target?.yaw??opts.yaw??0;oldPitch=target?.pitch??opts.pitch??0;oldRoll=target?.roll??opts.roll??0;
      if(t>=CATCH)caught=true;
    }
    const {nose,tail,bank,keel,crown,deckZ,beam,mass,heavy}=profile;
    phase=t<CATCH?"cast":t<BOARD?"lift":t<LANDED?"board":heavy?(t<FREE?"break":"sink"):t<FIRST?"deck":t<FATAL?"strike":"leave";
    const departure=heavy?0:max(0,t-8.09),drive=3.05*departure*departure;
    transform(boat.position,drive,0,-.32*drive);
    const {x,z}=boat.position,h=sea(x,z,time);
    const h0=sea(x-axisX.x*1.47,z-axisX.z*1.47,time),h1=sea(x+axisX.x*1.47,z+axisX.z*1.47,time);
    const h2=sea(x-axisZ.x*.76,z-axisZ.z*.76,time),h3=sea(x+axisZ.x*.76,z+axisZ.z*.76,time);
    boat.position.y=.17*(h0+h1+h2+h3)+.32*h;
    const resettle=t<LANDED?0:sin((t-LANDED)*10)*exp(-3*(t-LANDED));
    const bob=clamp((h2-h3)*.41,-.155,.155)+.016*sin(3*t)
      -(.016+.041*mass)*(smooth(1.5,3.7,t)-smooth(4.02,5.1,t))-.044*mass*resettle;
    boat.rotation.set(bob,bearing+(heavy?0:.23*smooth(8.06,9.08,t)),
      clamp((h1-h0)*.293,-.132,.132)+.013*cos(2.31*t)+(heavy?0:.05*smooth(8.14,9.16,t)),"YXZ");
    inv.copy(boat.quaternion).invert();
    const up=smooth(CATCH,BOARD,t),board=smooth(3.59,4.69,t),seat=smooth(4.29,LANDED,t);
    const placement=smooth(CATCH,3.42,t);
    const struggle=up*(1-smooth(4.20,4.89,t));
    const flop=t<LANDED?0:sin((t-LANDED)*12.1)*exp(-1.35*(t-LANDED))*(1-smooth(6.62,7.06,t));
    const kick=t<FIRST?0:sin((t-FIRST)*21)*exp(-7.5*(t-FIRST))*(1-smooth(6.89,7.24,t));
    const settlePitch=species===9?-.061:species===8?-.034:species===4?-.021:0;
    // Heavy catches swing *across* the gunwales. Their centre hits the
    // unsupported middle; the bow and stern fold down around that point.
    // Smaller catches retain the original lengthwise landing and beat.
    const fall=clamp((t-LANDED)/(FREE-LANDED));
    const plunge=fall*(1.85-.85*fall);
    const swing=smooth(3.29,LANDED,t);
    const yaw=heavy?-PI+.067+.136*sin(4.29*t)*struggle:
      -PI*.5+.111*sin(4.29*t)*struggle+.043*flop+.016*kick;
    const pitch=heavy?.21*struggle-.055*seat-.31*plunge:
      settlePitch+.126*struggle*(.82+.32*sin(7*t))+.045*flop+.043*kick;
    const roll=heavy?.161*struggle*sin(8.6*t)+.032*sin(PI*fall):
      bank*board+.139*struggle*sin(8.6*t)+.17*flop+.12*kick;
    poseQ.copy(boat.quaternion).multiply(localQ.setFromEuler(localE.set(-pitch,yaw,roll,"YXZ")));
    localE.setFromQuaternion(poseQ,"YXZ");
    fishYaw=turn(oldYaw,localE.y,placement);
    fishPitch=lerp(oldPitch,-localE.x,placement);
    fishRoll=turn(oldRoll,localE.z,placement);
    fore.set(sin(fishYaw)*cos(fishPitch),sin(fishPitch),cos(fishYaw)*cos(fishPitch));
    if(heavy){
      const peak=4.15,drop=clamp((t-peak)/(LANDED-peak));
      const hoist=(1.21+1.06*mass)*(.71+.29*smooth(3.08,peak,t)-drop*drop);
      socket.set(SEAM+.09*struggle*sin(t*4.43),DECK+keel+hoist,
        lerp(1.97+nose*.69,.24,swing)-.48*plunge);
    }else{
      const outer=max(1.64,beam*.84+.59+deckZ*.33);
      const py=DECK+keel+(.57+.22*mass)*(1-seat)+.104*abs(flop)+.047*abs(kick);
      socket.set(nose-.20+.085*struggle*sin(4.43*t),py,
        lerp(outer,deckZ,board)+.072*struggle*cos(4.85*t)+.021*flop);
    }
    socket.applyQuaternion(boat.quaternion).add(boat.position);
    const water=sea(socket.x,socket.z,time);
    if(heavy&&fall>0){
      const depth=1.03+1.1*keel;
      const below=max(water-depth,min(water-.41,ground(socket.x,socket.z)+.48+keel));
      socket.y=lerp(socket.y,below,plunge);
    }
    const y0=lerp(capture.y,min(capture.y,water-.94),smooth(CATCH,1.72,t));
    const near=lerp(y0,water-.84,smooth(CATCH,3.06,t));
    const lift=lerp(near,socket.y,smooth(2.73,BOARD,t));
    placed.lerpVectors(capture,socket,placement);placed.y=lift;
    if(t<CATCH)placed.copy(at);
    local.copy(placed).addScaledVector(fore,nose).sub(boat.position).applyQuaternion(inv);
    spot.copy(local);spot.y+=crown;
    spot.x+=.34;
    if(species===5)spot.z-=.327;
    if(species===9)spot.z-=.48;
    local.y+=min(.056,crown*.33);local.x+=.019;
    model.animate(t,local,spot,bob,profile);
    if(t>=CATCH&&!released){
      held=true;onLift?.(placed,fishYaw,fishPitch,fishRoll);
      if(heavy){
        if(t>=LANDED&&!broken){
          broken=true;
          const impact=transform(v(),SEAM,0,.24);
          impact.y=sea(impact.x,impact.z,time);
          onBreak?.(impact);
        }
        if(t>=FREE){
          held=false;released=true;
          onRelease?.({landed:false,broken:true});
        }
      }else{
        if(t>=FIRST&&strikes===0){strikes=1;onStrike?.({index:1,fatal:false});}
        if(t>=FATAL&&strikes===1){
          strikes=2;held=false;released=true;
          onStrike?.({index:2,fatal:true});
          onRelease?.({landed:true});
        }
      }
    }
    // Track the same point on the skiff in rough water without imparting
    // the skiff's roll to the horizon.
    if(heavy){
      const arc=smooth(2.3,3.95,t)-smooth(4.13,5.53,t);
      const pass=smooth(1.52,3.46,t)-smooth(3.46,5.21,t);
      transform(focus,.73+.28*arc,.77+.71*boat.position.y+arc*(.48+.68*keel),
        .26+pass*(1.19+nose*.48));
    }else{
      const wide=1-smooth(3.97,5.69,t);
      transform(focus,.245+min(.92,(nose+tail)*.15)*wide,.996+.64*boat.position.y+.16*mass+.088*wide,
        .122+.515*deckZ+wide*.55);
    }
    if(t>=(heavy?SUNK:END))clear();
    return active;
  }
  function camera(eye,look,aspect=1.6){
    if(!active)return 0;
    if(profile.heavy){
      const t=elapsed,dive=smooth(4.29,5.92,t),rise=smooth(1.28,3.41,t);
      const extent=profile.nose+profile.tail;
      const depth=(5.72+.57*max(0,extent-4)*rise+.30*rise+.29*dive)*max(1,min(2.8,1.27/max(.2,aspect)));
      const angle=.57+.45*rise-.39*dive;
      shot.copy(focus);
      view.copy(shot).addScaledVector(axisX,-depth*sin(angle)).addScaledVector(axisZ,depth*cos(angle));
      view.y+=depth*(.32+.11*rise+.09*dive);
      eye.copy(view);look.copy(shot);
      return smooth(.05,.74,t)*(1-smooth(5.68,6.81,t));
    }
    const t=elapsed,weight=smooth(.05,.74,t)*(1-smooth(8.03,8.75,t));
    const wide=1-smooth(3.81,5.57,t)+.25*smooth(7.39,8.28,t);
    const establish=1-smooth(1.15,3.39,t);
    const depth=(2.73+1.27*wide+.81*establish+.51*profile.mass+2.01*wide*profile.mass**2)*max(1,min(2.14,.99/max(.2,aspect)));
    const angle=.386+.155*establish-.151*smooth(3,5.74,t);
    shot.copy(focus).addScaledVector(axisX,-establish*.30);
    shot.y+=.15*establish-.065*wide+.183*profile.mass*wide;
    view.copy(shot).addScaledVector(axisX,-depth*sin(angle)).addScaledVector(axisZ,depth*cos(angle));
    view.y+=1.36-.23*wide+.27*profile.mass*wide+.21*smooth(6.41,8.37,t);
    eye.copy(view);look.copy(shot);return weight;
  }
  function deckPose(){
    return active&&strikes===2?{position:placed,yaw:fishYaw,pitch:fishPitch,roll:fishRoll}:null;
  }
  function inspect(){
    return {active,elapsed,phase,held,broken,heavy:!!profile.heavy,struck:strikes>0,strikes,released,
      focus:focus.clone(),boat:model?.boat.position.clone()??null};
  }
  return {start,update,clear,inspect,camera,deckPose};
}

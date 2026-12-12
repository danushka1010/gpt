// The angler. All dimensions are in metres. Boat-local +X is the bow,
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
    shader.fragmentShader=vary+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vFibre*vec3(1.,1.19,1.13);
      vec3 fw=fwidth(p);
      if(vGrain>.5 && vGrain<1.5){
        float ring=(p.y+p.z)*292.+2.53*sin(14.*p.x+27.*p.y)+sin(51.*p.z);
        float grain=.119*sin(ring)+.062*sin(2.8*ring+.31*p.x)+.047*cos(4.2*ring);
        diffuseColor.rgb*=1.+grain*(1.-smoothstep(.003,.014,fw.y+fw.z));
      }else if(vGrain>1.5){
        float ridges=.5*cos((p.x+p.z)*490.)+.5*sin(p.y*505.);
        diffuseColor.rgb*=1.+.104*ridges*(1.-smoothstep(.002,.008,length(fw)));
      }
    `);
  };
  const wood=new Set([0x8b512f,0xbb7743,0x81502d,0x9d623a,0xae734a,0xb77f55,0x704128,0xb07341,0xbf8852,0x8a4c2d,0x824124,0xab713a]);
  const colors=new Map(),tmp=new T.Vector3(),Y=new T.Vector3(0,1,0),q=new T.Quaternion();
  function part(parent,name,build){
    const p=[],c=[],idx=[],grain=[];
    const cloth=/Куртка|Штаны|непромоканец|шапка/.test(name);
    function vertex(x,y,z,tint,shade=1){
      if(!colors.has(tint))colors.set(tint,new T.Color(tint));
      const color=colors.get(tint);
      p.push(x,y,z);c.push(color.r*shade,color.g*shade,color.b*shade);grain.push(wood.has(tint)?1:cloth?2:0);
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

function skiff(part,boat){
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
    for(const x of [-1.825,1.38]){
      const s=(x+2.24)/4.92,z=width(s)+.08,y=sheer(s);
      cord(rope,[[x-.083,y,.62],[x,y+.06,z-.055],[x+.044,y-.058,z]],.011);
      lathe(cream,x+.04,y-.244,z,[[-.207,.001],[-.173,.044,.044,0,teal],[-.143,.075],[-.104,.08],[.094,.08],[.14,.077],[.172,.046,.046,0,teal],[.206,.032,.032,0,teal],[.207,.001]]);
    }
    box(teal,-.873,.3,-.098,.58,.325,.415);
    box(cream,-.873,.475,-.098,.605,.088,.444);
    for(const x of [-1.064,-.683])box(alloy,x,.43,.13,.047,.102,.024);
    lathe(alloy,.615,.16,-.157,[[0,.124],[.316,.167],[.329,.171],[.326,.152],[.203,.133,.133,0,0x344d55],[.192,.001]]);
    cord(alloy,[[.49,.43,-.16],[.528,.63,-.16],[.675,.63,-.16],[.749,.43,-.16]],.009);
  });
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
    foot.position.set(.225*s,.217,.336+.135*s);foot.rotation.y=s*.21;
    legs.push({s,thigh,boot,foot});
  }
  return {body,head,arms,legs};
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

function rig(T,scene){
  const boat=new T.Group(),part=workshop(T);boat.name="Ласточка · рыбак";scene.add(boat);
  skiff(part,boat);
  const {body,head,arms,legs}=sailor(part,boat);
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
  // An oversized soft foam prop compresses on contact and springs back.
  const prop=part(boat,"Мягкая колотушка",({lathe})=>{
    lathe(0x824124,0,0,0,[[-.13,.001],[-.12,.041],[-.097,.042],[-.081,.028],[.11,.033],[.145,.045,.045,0,gold],[.178,.053,.053,0,coral],[.255,.077,.077,0,coral],[.285,.083,.083,0,cream],[.328,.089,.089,0,cream],[.347,.094,.094,0,coral],[.465,.096,.096,0,coral],[.5,.093,.093,0,gold],[.535,.082,.082,0,gold],[.568,.062,.062,0,coral],[.591,.034,.034,0,coral],[.60,.001]],20);
  });
  const cork=part(boat,"Поплавок",({lathe})=>{
    lathe(cream,0,0,0,[[-.112,.004],[-.073,.004],[-.052,.022],[-.018,.036],[.006,.037],[.009,.038,.038,0,coral],[.04,.029,.029,0,coral],[.062,.008,.008,0,gold],[.102,.005,.005,0,gold],[.104,.001]],12);
  });
  const glints=[];
  const starGeometry=new T.OctahedronGeometry(1);
  const shine=new T.MeshBasicMaterial({color:0xffd360,toneMapped:false});
  for(let i=0;i<10;i++){
    const star=new T.Mesh(starGeometry,shine);
    star.name="Искра";boat.add(star);glints.push(star);
  }
  const rod=strand(T,boat,"Удилище",true),line=strand(T,boat,"Леска",false);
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
  function animate(t,attach,spot,bob){
    const wind=smooth(.08,.47,t)-smooth(.47,.78,t),cast=smooth(.41,.86,t);
    const weight=smooth(1.23,1.63,t)-smooth(5.65,5.97,t),strain=sin((t-1.5)*6.05);
    const lifted=smooth(1.46,3.78,t)-smooth(5.59,6.49,t);
    const reel=smooth(1.4,1.75,t)-smooth(3.32,3.74,t),pick=smooth(3.38,3.92,t);
    const raise=smooth(3.90,4.83,t),hit=smooth(4.955,5.22,t)-smooth(5.255,5.6,t);
    const settle=smooth(5.52,6.42,t),bounce=t<5.22?0:sin((t-5.22)*21)*exp(-7.6*(t-5.22));
    const lean=.072+.109*cast-.207*wind+.092*weight*strain*reel-.176*weight+.14*raise+.21*hit-.19*settle;
    body.position.set(-.048+.034*strain*reel+.079*hit,1.032-.061*weight-.058*hit+.02*strain*reel,.343-.031*weight);
    body.rotation.set(lean-bob*.33,-.12+.16*lifted+.12*wind-.18*hit,.04*reel*strain+.075*raise-.16*hit,"YXZ");
    head.rotation.set(.18+.21*cast-.17*lifted+.079*sin(t*4.9)-lean*.61+.14*hit,.21-.13*wind+.09*sin(t*2.1),-.035*strain,"YXZ");
    for(const l of legs){
      shoulder.set(l.s*.104,-.045,0).applyQuaternion(body.quaternion).add(body.position);
      pole.set(l.s*.23,0,.86);
      limb(l.thigh,l.boot,shoulder,l.foot.position,.418,.412);
    }
    const grip=angler.hand;
    grip.position.set(-.306-.084*wind-.092*lifted,1.276+.341*wind+.153*weight+.081*reel*strain+.136*lifted,
      .775-.24*wind+.203*cast-.158*weight-.114*lifted+.048*reel*cos(t*6));
    const sweep=.41-.91*wind+.84*cast-.21*weight-.83*lifted-.094*reel*strain-.27*settle;
    grip.rotation.set(sweep,-.078+.128*lifted,.052+.104*lifted+.064*wind,"YXZ");
    crank.rotation.x=-17.8*clamp(t-1.36,0,2.36);
    hand.set(.108,.049,0).applyQuaternion(crank.quaternion).add(crank.position).applyQuaternion(grip.quaternion).add(grip.position);
    // The spare hand travels down to the belt before the foam prop is raised.
    b.set(.244,.032,.065).applyQuaternion(body.quaternion).add(body.position);
    hand.lerp(b,pick);
    e.set(.52+.041*sin(t*8),1.88,.525);
    hand.lerp(e,raise);
    e.set(.433,1.622,.985);hand.lerp(e,hit);
    hand.lerp(b,settle);
    off.hand.position.copy(hand);
    prop.position.copy(b).lerp(hand,pick);
    const angle=lerp(2.91,-.123,raise-settle);
    normal.set(.87*sin(angle),cos(angle),.49*sin(angle)-.12*raise+.12*settle).normalize();
    // The direction at impact depends on the head height of this species.
    aim.subVectors(spot,hand).normalize();
    normal.lerp(aim,hit).normalize();
    prop.quaternion.setFromUnitVectors(up,normal);
    prop.scale.set(1+.10*hit,lerp(1,clamp((spot.distanceTo(hand)+.008)/.588,.68,1.23),hit)-.15*bounce,1+.1*hit);
    off.hand.quaternion.copy(grip.quaternion).slerp(prop.quaternion,pick);
    for(const l of arms){
      shoulder.set(l.s*.213,.425,.009).applyQuaternion(body.quaternion).add(body.position);
      pole.set(l.s*.67,-.96,-.13);
      limb(l.sleeve,l.forearm,shoulder,l.hand.position,.334,.326);
    }
    // Under tension the rod butt stays tangent to the palm. The tip folds
    // down towards the float as more of the catch comes out of the water.
    a.copy(up).applyQuaternion(grip.quaternion);
    start.copy(grip.position).addScaledVector(a,.215);
    curve.copy(start).addScaledVector(a,1.079);
    tip.copy(start).addScaledVector(a,1.905-.21*weight);
    tip.x+=.10*cast+.179*lifted;
    tip.y-=.08+.29*weight+.156*lifted+.065*reel*cos(5.9*t);
    tip.z+=.06+.30*lifted+.146*weight;
    rod(start,curve,tip);
    const throwLine=smooth(.43,1.32,t)-smooth(5.79,6.23,t);
    end.copy(tip);end.y-=.66+.15*sin(5*t);end.x+=.118*cos(4.9*t);end.z+=.22*wind;
    end.lerp(attach,throwLine);
    curve.lerpVectors(tip,end,.5);
    curve.y-=.16+.59*wind-.136*weight;
    curve.z+=.44*sin(PI*throwLine)+.068*wind;
    line(tip,curve,end);
    cork.position.copy(end).lerp(curve,min(.68,.16/max(.001,end.distanceTo(curve))));
    cork.quaternion.setFromUnitVectors(up,a.subVectors(curve,end).normalize());
    for(let i=0;i<glints.length;i++){
      const g=glints[i],u=clamp((t-5.22)/.55);
      g.visible=u>0&&u<1;
      if(!g.visible)continue;
      const ang=i*2.399+.3,rad=.10+.55*(1-(1-u)**3);
      g.position.copy(spot);g.position.x+=rad*sin(ang);g.position.y+=rad*(.42+.72*abs(cos(ang)))-.28*u*u;
      g.position.z+=rad*cos(ang)*.7;
      const k=(1-u)**.59;
      g.scale.set(.024*k,(.066+.043*abs(sin(ang)))*k,.023*k);
      g.rotation.z=-.9*sin(ang)+.48*u;
    }
  }
  return {boat,animate};
}

const CATCH=1.32,SUSPEND=3.88,STRIKE=5.22,DROP=5.825,RELEASE=6.46,END=8.5;
const offsets=[.30,.43,.50,.37,.92,.55,.68,.44,2.04,3.30];
const crowns=[.325,.36,.33,.412,.204,.143,.291,.245,.165,.222];
const brow=[.21,.177,.163,.11,.22,.072,.115,.074,-.177,.01];
function positionOf(t){return t?.position??t?.pos??t?.p??t;}
function readPosition(p,v){
  const q=positionOf(p);if(!q)return false;
  if(Array.isArray(q)||ArrayBuffer.isView(q))v.fromArray(q);else v.copy(q);
  return Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);
}

export function makeFisher(T,scene,reef){
  const v=()=>new T.Vector3(),origin=v(),anchor=v(),at=v(),capture=v(),local=v(),spot=v(),focus=v(),placed=v(),fore=v();
  const axisX=v(),axisZ=v(),landing=v(),candidate=v(),socket=v(),view=v(),shot=v(),inv=new T.Quaternion();
  let model=null,active=false,elapsed=0,begin=0,bearing=0,head=.30,cap=.325,phase="idle";
  let inset=0,held=false,struck=false,released=false,caught=false,oldYaw=0,oldPitch=0,fishYaw=0,fishPitch=0;
  const sea=(x,z,t)=>reef.surface?.(x,z,t??elapsed)??0;
  const ground=(x,z)=>reef.height?.(x,z)??-100;
  function transform(out,x,y,z){
    return out.copy(anchor).addScaledVector(axisX,x).addScaledVector(axisZ,z).setY(y);
  }
  // Reserve a water landing before release. Avoid islands, stone arches
  // and overhanging coral, testing both ends of long sharks as well.
  function chooseLanding(){
    const reach=head>1.9?head-.1:head>.8?1.1:.57;
    const gap=head>2.6?.99:head>1.9?.78:head>.8?.68:.56;
    const t=begin+RELEASE;
    function free(x,y,z,r){
      return reef.canSwim?reef.canSwim(x,y,z,.26,r):y>ground(x,z)+r;
    }
    let best=-Infinity;
    for(let i=0;i<49;i++){
      const r=i===0?0:i<13?.88:i<25?1.82:i<37?3.34:5.35;
      const u=i*2.399963;
      transform(candidate,.46+.94*head+sin(u)*r,0,2.324+.36*head+cos(u)*r);
      const {x,z}=candidate,ceiling=sea(x,z,t),floor=ground(x,z);
      const y=ceiling-max(.86,.42*head);
      if(y<floor+gap||!free(x,y,z,gap))continue;
      const a=bearing-PI*.5-.33,fx=sin(a)*reach,fz=cos(a)*reach;
      const quality=(free(x+fx,y-reach*.225,z+fz,gap*.52)?2:0)
        +(free(x-fx,y+reach*.206,z-fz,gap*.66)?2:0)-r*.12;
      if(quality>best){best=quality;landing.set(x,y,z);}
      if(quality>=4-r*.12)break;
    }
    if(best===-Infinity)landing.copy(origin);
  }
  function start(position,seed=1,time=0){
    if(!readPosition(position,origin))return false;
    model??=rig(T,scene);
    const {boat}=model;
    begin=Number.isFinite(time)?time:0;elapsed=0;
    held=struck=released=caught=false;
    // Try the seeded bearing first, then the wet side of a nearby beach.
    const yaw=((Math.imul((Number(seed)||0)|0,2654435761)>>>0)/4294967296)*tau;
    let best=-Infinity,angle=yaw;
    for(let i=0;i<12;i++){
      const r=yaw+i*2.39996323,c=cos(r),s=sin(r);
      let wet=100;
      for(const [x,z] of [[-2,-2.7],[0,-2.7],[2,-2.7],[0,-1.3],[.85,-.67],[1.82,-.46],[3.8,.32]]){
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
    const {target,alive=true,onLift,onStrike,onRelease}=opts;
    if(alive===false||!readPosition(target,at)){
      const release=held&&!released;clear();if(release){released=true;onRelease?.();}return false;
    }
    const t=elapsed=Number.isFinite(time)?max(elapsed,time-begin):elapsed+max(dt,0);
    const {boat}=model;
    if(!caught){
      const id=target?.species??opts.species??offsets.indexOf(target?.headOffset);
      head=clamp(target?.headOffset??offsets[id]??.3,.05,3.5);cap=crowns[id]??.31;inset=brow[id]??.1;
      capture.copy(at);oldYaw=target?.yaw??opts.yaw??0;oldPitch=target?.pitch??opts.pitch??0;
      if(t>=CATCH){caught=true;chooseLanding();}
    }
    phase=t<CATCH?"cast":t<SUSPEND?"lift":t<STRIKE?"hold":t<DROP?"strike":t<RELEASE?"drop":"leave";
    const departure=max(0,t-RELEASE);
    const drive=3.1*departure*departure;
    transform(boat.position,drive,0,-.32*drive);
    const {x,z}=boat.position,h=sea(x,z,time);
    const h0=sea(x-axisX.x*1.47,z-axisX.z*1.47,time),h1=sea(x+axisX.x*1.47,z+axisX.z*1.47,time);
    const h2=sea(x-axisZ.x*.76,z-axisZ.z*.76,time),h3=sea(x+axisZ.x*.76,z+axisZ.z*.76,time);
    boat.position.y=.17*(h0+h1+h2+h3)+.32*h;
    const bob=clamp((h2-h3)*.41,-.155,.155)+.016*sin(3*t)-.016*smooth(1.5,3.7,t);
    boat.rotation.set(bob,bearing+.23*smooth(6.5,7.8,t),clamp((h1-h0)*.293,-.132,.132)+.013*cos(2.31*t)+.08*smooth(6.5,7.66,t),"YXZ");
    inv.copy(boat.quaternion).invert();
    const up=smooth(CATCH,SUSPEND,t),drop=clamp((t-DROP)/(RELEASE-DROP));
    const flick=t>=STRIKE?sin((t-STRIKE)*16)*exp(-5.9*(t-STRIKE)):0;
    const yaw=bearing-PI*.5-.33+.086*sin(4.85*t)*up+.13*flick;
    fishYaw=turn(oldYaw,yaw,smooth(CATCH,3.35,t));
    fishPitch=lerp(oldPitch,.177+.063*sin(7*t)-.35*flick-.42*drop,smooth(CATCH,3.63,t));
    const roll=up*(.117*sin(8.9*t)+.028*cos(21*t)+.59*flick+.23*drop);
    fore.set(sin(fishYaw)*cos(fishPitch),sin(fishPitch),cos(fishYaw)*cos(fishPitch));
    // Pin the head to the same socket on different species. Long animals
    // extend their bodies out over the starboard water instead of the deck.
    socket.set(.237+.065*sin(t*4.51),1.39-cap+.025*sin(7.3*t)-.205*flick,1.437+.061*cos(5.25*t));
    socket.applyQuaternion(boat.quaternion).add(boat.position);
    placed.copy(socket).addScaledVector(fore,-head);
    // Reach a fixed near-surface depth first. A catch in a deep channel
    // still has a readable exit from the water and the same timing on peers.
    const y0=lerp(capture.y,min(capture.y,-1.05),smooth(CATCH,1.72,t));
    const water=sea(placed.x,placed.z,time);
    const near=lerp(y0,water-.84,smooth(CATCH,3.18,t));
    const lift=lerp(near,placed.y,smooth(2.82,SUSPEND,t));
    placed.lerpVectors(capture,placed,smooth(CATCH,3.72,t));placed.y=lift;
    if(drop>0)placed.lerp(landing,drop*drop);
    if(t<CATCH)placed.copy(at);
    if(t>=CATCH&&!released){
      held=true;
      onLift?.(placed,fishYaw,fishPitch,roll);
      if(t>=STRIKE&&!struck){struck=true;onStrike?.();}
      if(t>=RELEASE){held=false;released=true;onRelease?.();}
    }
    local.copy(placed).addScaledVector(fore,head).sub(boat.position).applyQuaternion(inv);
    spot.copy(local);spot.y+=cap;spot.x-=inset;spot.z-=inset*.25;
    local.y+=cap*.77;local.x-=.014;
    model.animate(t,local,spot,bob);
    // Keep the eyes, cork, hand and target in frame; the boat pitches
    // beneath the horizon, but the camera itself never rolls with it.
    transform(focus,.235+min(.56,head*.22),1.26+.6*boat.position.y,.91+.12*head);
    if(t>=END)clear();
    return active;
  }
  function camera(eye,look,aspect=1.6){
    if(!active)return 0;
    const t=elapsed;
    const weight=smooth(.05,.74,t)*(1-smooth(6.27,6.98,t));
    const wide=1-smooth(1.52,4.53,t)+.49*smooth(5.4,6.6,t);
    const establish=1-smooth(1.2,3.61,t);
    const depth=(2.77+.84*wide+1.21*establish+.15*head)*max(1,min(2.14,.96/max(.2,aspect)));
    const angle=.598-.211*establish-.118*smooth(.93,4.84,t);
    shot.copy(focus).addScaledVector(axisX,-establish*(.30+min(.56,head*.22)));
    shot.y+=.29*establish-.15*wide;
    view.copy(shot).addScaledVector(axisX,-depth*sin(angle)).addScaledVector(axisZ,depth*cos(angle));
    view.y+=.46+.43*wide+.19*smooth(5.4,6.47,t);
    eye.copy(view);look.copy(shot);return weight;
  }
  function inspect(){
    return {active,elapsed,phase,held,struck,released,focus:focus.clone(),boat:model?.boat.position.clone()??null};
  }
  return {start,update,clear,inspect,camera};
}

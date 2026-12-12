// Fixed-capacity foam and ballistic spray, reused for both swimmers.
export function makeSplashes(T,scene){
  const N=7,K=48,puff=[],root=new T.Group();
  scene.add(root);
  const ring=new T.RingGeometry(.73,1,64).rotateX(-Math.PI/2);
  function random(){return Math.random();}
  let next=0;
  for(let i=0;i<N;i++){
    const grp=new T.Group();
    root.add(grp);grp.visible=false;
    const wave=new T.Mesh(ring,new T.ShaderMaterial({
      uniforms:{age:{value:0},strength:{value:1}},transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.NormalBlending,
      vertexShader:`varying vec2 pos; void main(){pos=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 pos;uniform float age,strength;
      void main() {float a=atan(pos.y,pos.x);float r=length(pos);float d=r-.855-.047*sin(10.*a+3.*age)-.024*sin(23.*a-4.*age);
        float f=(1.-smoothstep(.006,.080,abs(d)))*(.48+.50*smoothstep(-.65,.88,sin(18.*a)+.6*sin(31.*a+4.*age)));
        float alpha=f*clamp((1.-age)*1.17,0.,.75)*strength;gl_FragColor=vec4(.76,.94,.95,alpha);}
      `}));
    wave.renderOrder=4;grp.add(wave);
    const xyz=new Float32Array(K*3), velocities=new Float32Array(K*3), opacity=new Float32Array(K);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute("aAlpha",new T.BufferAttribute(opacity,1).setUsage(T.DynamicDrawUsage));
    const spray=new T.Points(geometry,new T.ShaderMaterial({
      uniforms:{},transparent:true,depthWrite:false,blending:T.NormalBlending,
      vertexShader:`attribute float aAlpha;varying float vAlpha;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vAlpha=aAlpha;gl_Position=projectionMatrix*p;gl_PointSize=clamp((1.+aAlpha)*21./max(1.,-p.z),1.,8.);}`,
      fragmentShader:`varying float vAlpha;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);float a=(1.-smoothstep(.16,.5,d))*vAlpha;if(a<.025)discard;gl_FragColor=vec4(.79,.97,1.,a*.81);}`
    }));
    spray.frustumCulled=false;spray.renderOrder=5;grp.add(spray);
    puff.push({grp,wave,xyz,opacity,velocities,age:8,geometry,strength:1});
  }
  function emit(x,y,z,strength=1){
    const a=puff[next];next=(next+1)%N;
    a.strength=strength;a.age=0;a.grp.position.set(x,y+.032,z);a.grp.visible=true;a.wave.scale.setScalar(.58);
    a.wave.material.uniforms.strength.value=Math.min(1,strength);a.wave.material.uniforms.age.value=0;
    for(let j=0;j<K;j++){
      const ti=j*3,angle=(j/K+.034*(random()-.5))*Math.PI*2,speed=(.53+random()**.67*2.42)*strength;
      a.xyz[ti]=Math.cos(angle)*random()*.21;a.xyz[ti+1]=.04+random()*.13;a.xyz[ti+2]=Math.sin(angle)*random()*.21;
      a.velocities[ti]=Math.cos(angle)*speed;a.velocities[ti+1]=(.82+random()**.8*2.95)*Math.sqrt(strength);a.velocities[ti+2]=Math.sin(angle)*speed;
      a.opacity[j]=.67+random()*.33;
    }
    a.geometry.attributes.position.needsUpdate=true;a.geometry.attributes.aAlpha.needsUpdate=true;
  }
  function update(dt){
    for(const a of puff){
      if(a.age>1.38)continue;
      a.age+=dt;
      if(a.age>1.38){a.grp.visible=false;continue;}
      a.wave.material.uniforms.age.value=a.age/1.38;
      a.wave.scale.setScalar(.50+(a.age*1.72)*a.strength);
      for(let j=0;j<K;j++){
        if(a.opacity[j]<=0)continue;
        const m=j*3;
        a.velocities[m+1]-=9.8*dt;
        for(let n=0;n<3;n++)a.xyz[m+n]+=a.velocities[m+n]*dt;
        a.opacity[j]=a.xyz[m+1]<-.035?0:Math.max(0,a.opacity[j]-dt*.78);
      }
      a.geometry.attributes.position.needsUpdate=true;a.geometry.attributes.aAlpha.needsUpdate=true;
    }
  }
  return {emit,update};
}

'use strict';

// One shared, depth-tested shell. Its outer edge is the server's capture
// sphere, so side entry and steep dives read the same as a level approach.
// Front faces only: the projection drops away once the camera flies inside.
function createSignalBeacon(T,scene,world){
  const uniforms={seconds:{value:0},delivery:{value:0}};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 shell,viewRay;
      varying float range;
      void main(){
        shell=position;
        vec4 eye=modelViewMatrix*vec4(position,1.);
        viewRay=-eye.xyz;
        range=length(modelViewMatrix[3].xyz);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float seconds,delivery;
      varying vec3 shell,viewRay;
      varying float range;
      float hairline(float d,float width){
        float pixel=max(.0001,fwidth(d));
        return 1.-smoothstep(width,width+pixel,abs(d));
      }
      void main(){
        vec3 n=normalize(shell);
        float incidence=abs(dot(normalize(viewRay),mat3(viewMatrix)*n));
        float rim=1.-smoothstep(.04,.31,incidence);
        float azimuth=atan(n.z,n.x+.000001);
        // Interrupted equator with twelve bearing ticks. Paired bands
        // distinguish a receiver even with no colour information.
        float arc=cos(12.*azimuth);
        float band=mix(hairline(n.y,.008),hairline(abs(n.y)-.056,.006),delivery);
        float tick=hairline(sin(6.*azimuth),.04)*(1.-smoothstep(.07,.11,abs(n.y)));
        float edge=max(band*(1.-smoothstep(.72,.83,arc)),tick);
        float cap=hairline(abs(n.y)-.81,.004);
        float meridian=hairline(n.x*n.z,.003)*(1.-smoothstep(.45,.78,abs(n.y)));
        float sweep=fract(seconds*.45);
        float scan=hairline(n.y-mix(-1.,1.,sweep),.012)*sin(3.14159*sweep);
        float light=max(max(edge,rim),max(.38*scan,max(.24*meridian,.47*cap)));
        vec3 tint=mix(vec3(.37,.84,1.),vec3(.45,1.,.69),delivery);
        float alpha=(.025+.13*rim+.71*light)*(1.-smoothstep(900.,1660.,range));
        gl_FragColor=vec4(mix(tint,vec3(1.),.38*edge),alpha);
      }`
  });
  const shell=new T.Mesh(new T.SphereGeometry(1,64,32),material);
  shell.name='Signal envelope';
  shell.visible=false;
  scene.add(shell);
  return {draw(match,seconds){
    const t=match?.target;
    shell.visible=!!t && Math.abs(t.depth-world.distance)<1750;
    if(!shell.visible)return;
    shell.position.set(t.x,t.altitude,world.distance-world.offset-t.depth);
    shell.scale.setScalar(t.radius);
    uniforms.seconds.value=seconds;
    uniforms.delivery.value=match.carrier==null?0:1;
  }};
}

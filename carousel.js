/* A continuous spring in item units, with no modulo jump in world space. */
class CarouselAxis {
  constructor(length, onPass = () => {}) {
    this.length = length;
    this.onPass = onPass;
    this.position = this.velocity = this.target = this.current = 0;
    this.impact = this.angularSpeed = 0;
    this.dragging = false;
  }
  index(x = this.current) { return (x % this.length + this.length) % this.length; }
  select(index) {
    const delta = this.index(index - this.current);
    this.target = this.current + (delta > this.length/2 ? delta - this.length : delta);
  }
  moveTo(x) {
    this.position = x;
    for (let destination = Math.round(x); this.current !== destination; ) {
      const direction = Math.sign(destination - this.current);
      this.current += direction;
      this.angularSpeed = -direction * 3.3;
      this.onPass(this.index(), direction);
    }
  }
  begin() { this.velocity = 0; this.dragging = true; this.target = this.current; }
  drag(x, speed) {
    this.velocity = Math.min(10, Math.max(-10, speed));
    this.moveTo(x);
  }
  end() {
    this.dragging = false;
    this.target = Math.round(this.position + this.velocity * .165);
  }
  tick(dt, reduced = false) {
    if (reduced) {
      this.velocity = this.impact = this.angularSpeed = 0;
      if (!this.dragging) this.moveTo(this.target);
      return;
    }
    // Semi-implicit Euler, substepped for 30 Hz phones and irregular frame delivery.
    const n = Math.ceil(dt * 180);
    for (let k = 0; k < n; ++k) {
      const h = dt / n;
      if (!this.dragging) {
        this.velocity += (320*(this.target-this.position) - 28*this.velocity) * h;
        if (Math.abs(this.target-this.position)<.0001 && Math.abs(this.velocity)<.002) {
          this.velocity = 0;
          this.moveTo(this.target);
        } else this.moveTo(this.position + h*this.velocity);
      }
      this.angularSpeed += (-1270*this.impact - 15*this.angularSpeed) * h;
      this.impact += h*this.angularSpeed;
    }
  }
}

// Measured cross sections of the contour bottle. Each row is height, radius
// in the source texture. Normals and surface angle are evaluated per fragment.
const contours = [[0,15],[4,72],[10,103],[15,116],[24,125],[37,131],[70,137],[79,138],[83,116],[94,119],[129,129],[140,129],[157,113],[194,114],[227,117],[266,125],[290,129],[343,147],[385,158],[425,176],[480,200],[538,222],[580,232],[609,237],[634,235],[645,240],[710,254],[775,262],[855,265],[963,264],[986,262],[1002,267],[1040,262],[1110,248],[1190,232],[1260,223],[1304,220],[1360,223],[1425,232],[1480,249],[1540,263],[1585,268],[1654,266],[1700,258],[1729,249],[1747,238],[1756,224],[1762,202],[1766,163],[1772,94],[1774,0]];

class BottleRenderer {
  constructor(canvas, fallback, textures) {
    this.canvas = canvas;
    this.fallback = fallback;
    this.images = textures;
    try { this.setup(); }
    catch (e) { console.warn('Switching to CSS 3D:',e.message); this.useFallback(); }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.useFallback(); });
    canvas.addEventListener('webglcontextrestored', () => {
      try { this.setup(); this.canvas.hidden = true; this.recovered = true; }
      catch { this.useFallback(); }
    });
  }
  useFallback() {
    this.gl = null;
    this.canvas.hidden = true;
    this.urls ||= this.images.map(t => t.toDataURL('image/webp',.93));
    this.fallback.replaceChildren();
    this.nodes = this.urls.map(url => {
      const node = document.createElement('div');
      node.style.backgroundImage = 'url(' + url + ')';
      this.fallback.append(node);
      return node;
    });
  }
  setup() {
    const gl = this.gl = this.canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,depth:false,powerPreference:'low-power'});
    if (!gl) throw Error('No WebGL context');
    const program = gl.createProgram();
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    };
    compile(gl.VERTEX_SHADER, `
      precision highp float;
      attribute vec3 profile;
      uniform vec2 viewport;
      uniform vec4 pose;
      uniform vec4 motion;
      uniform float mirror;
      varying vec2 uv;
      varying vec2 normal;
      varying float level;
      void main(){
        float a=profile.z;
        float h=profile.x;
        float r=profile.y;
        float x=sin(a)*r*.85;
        float z=cos(a)*r*.85;
        float y=h-1.;
        // Perspective around the axis. Pitch is about the foot.
        float py=y*cos(motion.y)-z*sin(motion.y);
        float pz=y*sin(motion.y)+z*cos(motion.y);
        float c=cos(pose.w),s=sin(pose.w);
        vec2 p=vec2(x*c-py*s, x*s+py*c)*pose.z/(1.-pz*.105);
        p.y*=mirror;
        if(mirror<0.) p.x+=sin(h*266.+motion.w*2.)*1.8;
        vec2 clip=2.*(pose.xy+p)/viewport-1.;
        gl_Position=vec4(clip.x,-clip.y,0.,1.);
        // World azimuth minus rotating material azimuth gives a cylindrical wrap.
        float u=sin(clamp(a-motion.x,-1.495,1.495));
        uv=vec2(.5+u*r*1.98,h);
        normal=vec2(sin(a),cos(a)); level=h;
      }`);
    compile(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D art;
      uniform vec4 motion;
      uniform float mirror;
      uniform vec3 tint;
      uniform float sparkle;
      varying vec2 uv;
      varying vec2 normal;
      varying float level;
      void main(){
        vec4 m=texture2D(art,uv);
        float k=motion.z;
        float x=normal.x;
        float rim=pow(1.-max(0.,normal.y),2.);
        float band=x-.63-.11*sin(motion.w*1.5)-.18*motion.x;
        float strip=exp(-band*band*280.)+.53*exp(-pow(abs(x+.73-.14*motion.x),2.)*480.);
        float d=x-(sparkle*2.8-1.4)+.33*(level-.5);
        float sweep=exp(-d*d*52.)*step(.01,sparkle)*step(sparkle,.999);
        float shine=.07*strip+.27*sweep;
        vec3 rgb=m.rgb*(.95+.11*normal.y)+vec3(shine)*(m.r+.24)+tint*rim*.43;
        rgb=rgb*k+(tint*.13+vec3(.055))*rim;
        if (mirror<0.) {
          if(level<.69) discard;
          float ripple=.73+.22*sin(level*858.+motion.w)+.1*sin(level*534.);
          m.a*=.37*smoothstep(.7,1.,level)*ripple;
        }
        gl_FragColor=vec4(rgb*m.a,m.a);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.uni={};
    for (const id of ['viewport','pose','motion','mirror','tint','sparkle']) this.uni[id]=gl.getUniformLocation(program,id);
    const vertices = [], indices = [], segments=64;
    for (let i=0;i<contours.length;i++) {
      const [y,r]=contours[i];
      for(let j=0;j<=segments;j++){
        vertices.push(y/1774,r/1774,(j/segments-.5)*Math.PI);
        const b=i*(segments+1)+j, a=b-segments-1;
        if(i&&j) indices.push(a-1,a,b,b,b-1,a-1);
      }
    }
    this.size=indices.length;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(program,'profile');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    const source=document.createElement('canvas');
    source.width=Math.min(innerHeight*devicePixelRatio,2048)>1370?1024:512;
    source.height=source.width*2;
    const ctx=source.getContext('2d');
    ctx.imageSmoothingQuality='high';
    this.textures=this.images.map(tex=>{
      const t=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,t);
      ctx.clearRect(0,0,source.width,source.height);
      ctx.drawImage(tex,0,0,source.width,source.height);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.generateMipmap(gl.TEXTURE_2D);
      for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      return t;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    this.fallback.replaceChildren();
    this.canvas.hidden=false;
  }
  draw(items, w, h, time, tint) {
    const gl=this.gl;
    if (!gl) {
      const visible=new Set();
      for (const p of items) {
        const el=this.nodes[p.index]; visible.add(el);
        el.hidden=false;
        Object.assign(el.style,{
          width:p.height*.425+'px',height:p.height+'px',
          transform:'translate3d('+(p.x-p.height*.2125)+'px,'+(p.y-p.height)+'px,0) perspective(1100px) rotateZ('+p.roll+'rad) rotateY('+p.spin+'rad) rotateX('+p.pitch+'rad)',
          filter:'brightness('+(p.light*(1+.17*Math.sin(p.sweep*Math.PI)))+') drop-shadow(0 0 2px #ffffff38)',
          zIndex:String(Math.round(20*p.light))
        });
      }
      for (const el of this.nodes) if (!visible.has(el)) el.hidden=true;
      return;
    }
    if (this.recovered) { this.canvas.hidden=false; this.recovered=false; }
    const scale=Math.min(devicePixelRatio||1,2,2600/w,2300/h);
    const cw=Math.round(w*scale),ch=Math.round(h*scale);
    if (this.canvas.width!==cw || this.canvas.height!==ch){
      this.canvas.width=cw; this.canvas.height=ch;
      gl.viewport(0,0,cw,ch);
    }
    const u=this.uni;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.viewport,w,h);
    gl.uniform3fv(u.tint,tint);
    for(const p of items) {
      gl.bindTexture(gl.TEXTURE_2D,this.textures[p.index]);
      gl.uniform4f(u.pose,p.x,p.y,p.height,p.roll);
      gl.uniform4f(u.motion,p.spin,p.pitch,p.light,time%628);
      gl.uniform1f(u.sparkle,p.sweep);
      for(const side of [-1,1]){
        gl.uniform1f(u.mirror,side);
        gl.drawElements(gl.TRIANGLES,this.size,gl.UNSIGNED_SHORT,0);
      }
    }
  }
}

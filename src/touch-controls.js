// Independent pointer IDs allow simultaneous joystick and yaw input.
export function installTouchControls({look, action, blocked}) {
  const values = new Map();
  const media = matchMedia('(any-pointer: coarse)');
  const root = document.createElement('div');
  root.id = 'touch-flight';
  root.innerHTML = '<div class="touch-stick" data-stick="flight" aria-label="Bank and throttle"><span>THROTTLE / BANK</span><i></i></div><div class="touch-stick" data-stick="height" aria-label="Climb and camera"><span>CLIMB / LOOK</span><i></i></div><div class="touch-yaw"><button data-hold="KeyQ">Yaw L</button><button data-hold="KeyE">Yaw R</button><button data-action="KeyP">Pause</button><button data-action="KeyC">Centre</button></div>';
  document.getElementById('ui').append(root);
  const releases = [];
  function bind(el, move, end) {
    let id = null;
    function release() {
      if (id === null) return;
      const old = id; id = null;
      end();
      if (el.hasPointerCapture(old)) el.releasePointerCapture(old);
    }
    el.addEventListener('pointerdown', e => {
      if (id !== null || blocked()) return;
      e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); move(e);
    });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      el.addEventListener(event, e => { if (e.pointerId === id) release(); });
    }
    releases.push(release);
  }
  for (const stick of root.querySelectorAll('[data-stick]')) {
    const flight = stick.dataset.stick === 'flight';
    const codes = flight ? ['KeyA','KeyD','KeyW','KeyS'] : ['Space','ShiftLeft'];
    const knob = stick.querySelector('i');
    let camera = 0;
    bind(stick, e => {
      const r = stick.getBoundingClientRect(), radius = r.width * .36;
      let x = (e.clientX-r.left-r.width/2)/radius, y = (e.clientY-r.top-r.height/2)/radius;
      const length = Math.max(1, Math.hypot(x,y)); x/=length; y/=length;
      knob.style.transform = 'translate('+x*radius+'px,'+y*radius+'px)';
      const axis = v => Math.abs(v)<.14 ? 0 : Math.sign(v)*(Math.abs(v)-.14)/.86;
      x=axis(x); y=axis(y);
      if (flight) {
        [Math.max(0,-x),Math.max(0,x),Math.max(0,-y),Math.max(0,y)].forEach((v,i)=>values.set(codes[i],v));
      } else {
        values.set('Space',Math.max(0,-y)); values.set('ShiftLeft',Math.max(0,y)); camera=x;
      }
    }, () => { codes.forEach(k=>values.delete(k)); camera=0; knob.style.transform=''; });
    if (!flight) {
      let previous=0;
      function tick(now) {
        const dt=Math.min(.05,(now-previous)/1000); previous=now;
        if (camera && !blocked()) look(camera*dt*1.8);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
  }
  for (const button of root.querySelectorAll('[data-hold]')) {
    const code=button.dataset.hold;
    bind(button,()=>values.set(code,1),()=>values.delete(code));
  }
  for (const button of root.querySelectorAll('[data-action]')) {
    button.addEventListener('click',()=>{if(!blocked()) action(button.dataset.action);});
  }
  function clear(){ releases.forEach(fn=>fn()); values.clear(); }
  function sync(){ root.hidden=!media.matches; clear(); }
  media.addEventListener('change',sync); sync();
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  new MutationObserver(()=>{if(blocked()) clear();}).observe(document.getElementById('chart'),{attributes:true,attributeFilter:['hidden']});
  return {value: code=>blocked()?0:(values.get(code)||0),clear};
}

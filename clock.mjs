export function timer(expire) {
  let on = false, w = 0, b = 0, turn = 'w', start = 0, interval = null;

  function tick() {
    if (!on) return;
    const now = performance.now();
    const elapsed = Math.floor((now - start) / 100) * 100;
    const remaining = turn === 'w' ? w - elapsed : b - elapsed;
    if (remaining <= 0) {
      on = false;
      clearInterval(interval);
      document.getElementById('clock'+turn).textContent='00:00';
      expire(turn);
    } else {
      document.getElementById(`clock${turn}`).textContent = formatTime(remaining);
    }
  }

  function formatTime(ms) {
    const s = Math.ceil(Math.max(0,ms) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  return {
    reset(seconds, t) {
      w = b = seconds * 1000;
      turn = t;
      start = performance.now();
      clearInterval(interval);
      on=seconds>0;
      if(!on){
        for(const id of ['clockw','clockb'])document.getElementById(id).textContent='';
        return;
      }
      interval = setInterval(tick, 100);
      document.getElementById(`clockw`).textContent = formatTime(w);
      document.getElementById(`clockb`).textContent = formatTime(b);
    },
    switchTo(t) {
      if(!on || turn===t)return;
      const now=performance.now();
      if(turn==='w') w-=now-start; else b-=now-start;
      start=now;
      tick();
      turn=t;
    },
    stop() {
      on = false;
      clearInterval(interval);
    },
    read(color) {
      return on ? formatTime((color === 'w' ? w : b) - (color===turn?performance.now()-start:0)) : '';
    }
  };
}

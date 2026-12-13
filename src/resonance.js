// Clock runs on world time, so pausing the match freezes the pulse too.
export function samplePulse(event, time) {
  const phase = Math.min(2, event.anchorPhase || 0);
  const period = [4,3.55,3.1][phase];
  const t = Math.max(0,time - event.pulseStart);
  const beat = Math.floor(t/period);
  const fraction = t/period - beat;
  const used = event.lastBeat === beat;
  return { phase, beat, fraction, used, ready:!used && fraction>=.36 && fraction<=.64 };
}

export function syncPulse(event,time,onPylon) {
  if (!onPylon || event.anchored || event.resolved || !event.anchorStarted) {
    event.pulseStart = null;
    return;
  }
  if (event.pulseStart == null || event.pulsePhase !== event.anchorPhase) {
    event.pulsePhase=event.anchorPhase;
    event.pulseStart=time;
    event.lastBeat=-1;
  }
}

export function tryPulse(event,time,seconds) {
  if (event?.pulseStart == null || event.pulsePhase!==event.anchorPhase ||
      event.resolved || event.anchored || !event.anchorStarted) return null;
  const p=samplePulse(event,time);
  if (p.used) return 'wait';
  event.lastBeat=p.beat;
  if (!p.ready) return 'miss';
  const limit=seconds*(p.phase+1)/3;
  event.anchorT=Math.min(limit,event.anchorT+Math.min(6,seconds/12));
  return 'hit';
}

export function renderPulse(el,event,now) {
  const active=event?.pulseStart != null && !event.anchored && !event.resolved;
  if (!active) {
    if (!el.hidden) el.hidden=true;
    return;
  }
  el.hidden=false;
  const p=samplePulse(event,now);
  const status=p.used?'等待下一拍':p.ready?'现在同步':'光标进入亮区时互动';
  const state=(p.phase+1)+' / 3　'+status;
  if (el.firstElementChild.textContent!==state) el.firstElementChild.textContent=state;
  el.classList.toggle('ready',p.ready);
  el.style.setProperty('--pulse',p.fraction.toFixed(3));
}

export const cast = [
  { id:'kate', name:'凯特', en:'Kate', image:'Kate', ink:'#d74364' },
  { id:'lingna', name:'玲娜', en:'Lingna', image:'Lingna', ink:'#c95121' },
  { id:'buwen', name:'布雯·叶', en:'Buwen Ye', image:'BuwenYe', ink:'#687044' },
  { id:'yukino', name:'二里缘雪乃', en:'Nirien Yukino', image:'NirienYukino', ink:'#825741' },
];
export function galleryMarkup() {
  return `<dialog class="artbook" aria-label="角色原画">
    <header><b>人物志</b><span>CHARACTER ARCHIVE</span><output></output><button class="book-close" aria-label="返回标题">×</button></header>
    <button class="art-print" aria-label="放大查看角色设定图"><img decoding="sync" fetchpriority="high"><i>＋</i></button>
    <footer><button data-step="-1" aria-label="上一位">←</button>
      <div><strong></strong><small></small></div>
      <button data-step="1" aria-label="下一位">→</button>
    </footer>
  </dialog>`;
}
export function mountGallery(root) {
  const host = root.querySelector('.artbook');
  const img = host.querySelector('img');
  let index = 0;
  const select = delta => {
    index = (index + delta + cast.length) % cast.length;
    const c = cast[index];
    root.style.setProperty('--ink',c.ink);
    host.querySelector('strong').textContent = c.name;
    host.querySelector('small').textContent = c.en;
    host.querySelector('output').textContent = '0'+(index+1)+' / 04';
    img.alt = c.name + ' · Praze';
    img.src = 'imageResourse/' + c.image + '_wm.png';
    img.getAnimations?.().forEach(a=>a.cancel());
    if (delta && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      img.animate?.([{opacity:.25,transform:'translateX('+delta*12+'px)'},{opacity:1,transform:'none'}],{duration:280});
  };
  for (const b of host.querySelectorAll('[data-step]')) b.onclick=()=>select(+b.dataset.step);
  let start;
  const page = host.querySelector('.art-print');
  page.onpointerdown = e => { start = e.clientX; page.setPointerCapture?.(e.pointerId); };
  page.onpointerup = e => {
    if (start != null && Math.abs(start-e.clientX)>38) {
      select(start>e.clientX ? 1 : -1);
      start = null;
    }
  };
  page.onclick = e => {
    if (e.detail && start == null) return;
    const dialog = document.createElement('dialog');
    dialog.className='art-view';
    dialog.innerHTML='<button type="button" aria-label="返回标题">关闭 ×</button><div><img></div>';
    const full = dialog.querySelector('img');
    full.src = img.src;
    full.alt = img.alt;
    full.onclick = () => dialog.classList.toggle('zoom');
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  };
  root.querySelector('#title-cast').onclick = () => {
    select(0);
    host.showModal();
  };
  host.querySelector('.book-close').onclick = () => host.close();
  host.addEventListener('keydown',e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      select(e.key==='ArrowLeft'?-1:1);
    }
  });
}

const aliases = new Map([
  ['凯特','kate'],['玲娜','lingna'],['布雯','buwen'],['叶','buwen'],
  ['布雯·叶','buwen'],['雪乃','yukino'],['二里缘雪乃','yukino']
]);
export function faceOf(name) {
  return aliases.get(name) || '';
}

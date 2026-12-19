// 24-unit line drawings remain legible when a portrait is only a few pixels wide.
const outlines = new Map(Object.entries({
  头盔壳:'M2 14C2 0 21 0 21 13L23 15H14V20H8L6 15H2ZM7 10L9 7',
  面罩:'M2 6Q12 3 22 6L20 16L14 18L12 15L10 18L4 16ZM6 12L9 9M10 12L13 9',
  插板:'M4 8L8 3H16L20 8V20L12 22L4 20ZM8 10L12 7L16 10M8 15L12 12L16 15',
  纤维:'M4 3H8Q12 11 16 3H20L19 10L22 13L20 21H4L2 13L5 10ZM7 13H17M7 17H17',
  外骨骼:'M12 3V21M3 4L8 6V10L12 12L16 10V6L21 4M3 9V15L8 18V21M21 9V15L16 18V21M8 15H16',
  盾体:'M3 5L12 2L21 5V12Q21 18 12 22Q3 18 3 12ZM8 8H16V11H8Z',
  观察窗:'M2 6H22V18H2ZM6 14L10 10M12 14L16 10'
}));
export function armorIcon(layer,broken){
  const path=outlines.get(layer)||'M12 2L21 6V13L12 22L3 13V6ZM12 8V13M12 16V17';
  return `<svg viewBox="-6 -6 36 36" role="img" aria-label="${outlines.has(layer)?layer:'护具'}${broken?'破损':'命中'}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
    <circle cx="12" cy="12" r="16" stroke-width="1.6" ${broken?'stroke-dasharray="5 5"':''}/>
    <path d="${path}"/>${broken?'<path d="M16 0L9 12H15L8 24" stroke="#10161d" stroke-width="5"/><path d="M16 0L9 12H15L8 24"/>':''}</svg>`;
}

const layers=['头盔壳','面罩','插板','纤维','外骨骼','盾体','观察窗'];
export function armorIcon(layer,broken){
  const i=layers.indexOf(layer),tile=i<0?7:i;
  return `<i role="img" aria-label="${layers[i]||'护具'}${broken?'破损':'命中'}" class="impact-tile" style="background-position:${tile%4*100/3}% ${Math.floor(tile/4)*100/3}%"></i>`;
}

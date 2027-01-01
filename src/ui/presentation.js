// Single-stroke menu glyphs. Keep the text label as the accessible name.
const paths = {
  play:'M6 3L20 12 6 21Z',
  online:'M4 10V4H10 M14 4H20V10 M20 14V20H14 M10 20H4V14 M9 12H15 M12 9V15',
  local:'M2 19Q2 13 8 13T14 19 M8 4a3.5 3.5 0 1 0 .01 0 M16 5a3 3 0 1 1 0 6 M16 14Q22 14 22 19',
  roster:'M5 21V18Q5 14 12 14T19 18V21 M12 3a4 4 0 1 0 .01 0',
  training:'M12 3a9 9 0 1 0 .01 0 M12 8a4 4 0 1 0 .01 0 M12 1V5 M12 19V23',
  tournament:'M6 4H18V9Q18 15 12 16Q6 15 6 9Z M6 6H2Q2 12 7 12 M18 6H22Q22 12 17 12 M12 16V21 M8 21H16',
  watch:'M2 12Q12 -3 22 12Q12 27 2 12Z M12 9a3 3 0 1 0 .01 0',
  studio:'M3 7L12 2 21 7V17L12 22 3 17Z M3 7L12 12 21 7 M12 12V22',
  settings:'M3 7H8 M12 7H21 M3 17H13 M17 17H21 M10 5a2 2 0 1 0 .01 0 M15 15a2 2 0 1 0 .01 0',
  exit:'M10 3H4V21H10 M9 12H21 M16 7L21 12 16 17',
};
export function glyph(name){
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',paths[name]||paths.play);
  svg.append(path);
  return svg;
}

export function reveal(node, distance=12){
  if(!node.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  node.getAnimations().filter(a=>a.id==='reveal').forEach(a=>a.cancel());
  node.animate([{opacity:.28,translate:distance+'px 0'},{opacity:1,translate:'0 0'}],
    {id:'reveal',duration:330,easing:'cubic-bezier(.16,.8,.28,1)'});
}

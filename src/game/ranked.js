// Only formats with an unambiguous winner or winning team.
export const competitive=new Set(['1v1','2v2','ffa3','ffa4','ffa5','last','squads','tag','cup']);

export function rankedIssue(cfg,players){
  if(!competitive.has(cfg.format))return 'Choose a competitive format.';
  if(cfg.mode!=='balanced')return 'Ranked requires Balanced mode.';
  const seats=cfg.slots.map(s=>s.who);
  if(seats.filter(id=>id.startsWith('h:')).length!==1 ||
     seats.length!==players.length+1 || new Set(seats).size!==seats.length ||
     players.some(p=>p.offline||!seats.includes(p.peer)))
    return 'Ranked requires one host and a different connected friend in each remaining slot.';
  return '';
}

// Freeze the ratings at match start. Compare each player with the opposing
// side of the result, excluding teammates and other losing players.
export function scoreRows(rows,looks){
  const rating=r=>looks.get(r.who).rating;
  for(const row of rows){
    const rivals=rows.filter(r=>r.won!==row.won);
    if(!rivals.length)throw Error('Incomplete ranked result');
    const average=rivals.reduce((sum,r)=>sum+rating(r),0)/rivals.length;
    const adjustment=Math.max(-8,Math.min(8,Math.round((average-rating(row))/25)));
    row.delta=Math.max(-rating(row),(row.won?25:-10)+adjustment)||0;
  }
  return rows;
}

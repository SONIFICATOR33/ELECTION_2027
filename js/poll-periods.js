// Display-only aggregation of the game's dated surveys; never feeds player scores.
export function fortnightSeries(rows, ids, {year=2026, start='2026-09-01'}={}) {
  const first=Date.parse(start+'T00:00:00Z');
  const polls=rows.map(row=>({row,date:Date.parse(`${year}-${row[0]}T00:00:00Z`)}))
    .filter(p=>Number.isFinite(p.date) && p.date>=first);
  if (!polls.length) return [];
  const last=Math.max(...polls.map(p=>p.date)), periods=[];
  const firstMonth=new Date(first).getUTCMonth(), lastMonth=new Date(last).getUTCMonth();
  for(let month=firstMonth;month<=lastMonth;month++) {
    const days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
    for(const [a,b] of [[1,15],[16,days]]) {
      const from=Math.max(first,Date.UTC(year,month,a));
      const periodEnd=Date.UTC(year,month,b), to=Math.min(periodEnd,last);
      if(from>last || from>to) continue;
      const selected=polls.filter(p=>p.date>=from && p.date<=to);
      const values={}, counts={};
      ids.forEach((id,index)=>{
        const v=selected.map(p=>p.row[index+2]).filter(Number.isFinite);
        counts[id]=v.length;
        values[id]=v.length ? v.reduce((sum,n)=>sum+n,0)/v.length : null;
      });
      periods.push({from,to,periodEnd,partial:to<periodEnd,values,counts,count:selected.length});
    }
  }
  return periods;
}

// A missing measurement breaks the line instead of inventing a flat or interpolated point.
export function measuredSegments(values) {
  const segments=[];
  let segment=[];
  values.forEach((value,i)=>{
    if(Number.isFinite(value)) segment.push([i,value]);
    else if(segment.length) {segments.push(segment);segment=[];}
  });
  if(segment.length) segments.push(segment);
  return segments;
}

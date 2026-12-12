import {useMemo, useState} from 'react';
export type Incident = {id:number; category:string; location:string; description:string; created_at:string};
export function relations(incidents: Incident[]) {
 const edges: {a:number;b:number;reason:string}[] = [];
 for (let a = 0; a < incidents.length; a++) for (let b = a + 1; b < incidents.length; b++) {
  const category = incidents[a].category === incidents[b].category;
  const location = incidents[a].location === incidents[b].location;
  if (category || location) edges.push({a,b,reason: [category && 'same category',location && 'same location'].filter(Boolean).join(' and ')});
 }
 return edges;
}
export default function IncidentNetwork({incidents}: {incidents: Incident[]}) {
 const [selected, setSelected] = useState<number | null>(null);
 const nodes = useMemo(() => incidents.slice(0, 36).map((incident, i, all) => {
  const angle = i * 2.39996, radius = 35 + Math.sqrt(i / Math.max(1, all.length - 1)) * 145;
  return {...incident, x:250 + Math.cos(angle)*radius, y:220 + Math.sin(angle)*radius};
 }), [incidents]);
 const edges = useMemo(() => relations(nodes), [nodes]);
 const current = incidents.find(item => item.id === selected);
 return <div className="network-wrap">
  {nodes.length ? <><svg viewBox="0 0 500 440" className="incident-network" role="img" aria-label={`${nodes.length} recent private reports. Connections indicate matching categories or locations. Use the report list below to select a report.`}>
   {edges.map(({a,b,reason}) => <path key={`${a}-${b}`} d={`M${nodes[a].x},${nodes[a].y} Q250,220 ${nodes[b].x},${nodes[b].y}`} className={selected === nodes[a].id || selected === nodes[b].id ? 'edge active' : 'edge'}><title>{reason}</title></path>)}
   {nodes.map((node,i) => <g key={node.id} className={selected === node.id ? 'node selected' : 'node'} onClick={() => setSelected(node.id)} aria-hidden="true"><ellipse cx={node.x} cy={node.y} rx={19+(i%3)*3} ry={15+(i%2)*6} transform={`rotate(${i*33},${node.x},${node.y})`}/><text x={node.x} y={node.y+4} textAnchor="middle">{i+1}</text></g>)}
  </svg><p className="fine-print">Lines = identical category or location, never a causal claim. Showing {nodes.length} of {incidents.length} private reports.</p></> : <div className="empty-network"><span>∅</span><h2>No reports yet.</h2><p>Your network grows from the barriers you record.</p></div>}
  <ol className="report-list">{incidents.map((incident,i) => <li key={incident.id}><button type="button" aria-pressed={selected === incident.id} onClick={() => setSelected(incident.id)}><span>{String(i+1).padStart(2,'0')}</span><strong>{incident.category}</strong><small>{incident.location}</small></button></li>)}</ol>
  {current && <article className="report-detail" aria-live="polite"><span className="eyebrow">SELECTED REPORT / {current.id}</span><h2>{current.category}</h2><p>{current.description}</p><small>{current.location} · {current.created_at}</small><p className="fine-print">Related reports share: {edges.filter(edge => nodes[edge.a].id === current.id || nodes[edge.b].id === current.id).map(edge => edge.reason).filter((value,index,all) => all.indexOf(value) === index).join('; ') || 'no matches in the visible network'}.</p></article>}
 </div>;
}

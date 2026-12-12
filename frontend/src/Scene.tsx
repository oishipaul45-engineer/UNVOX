import {Component, lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode} from 'react';
const Organism = lazy(() => import('./Organism'));

export function StaticOrganism() {
 const gradient = useId();
 return <svg className="static-organism" viewBox="0 0 600 600" aria-hidden="true"><defs><linearGradient id={gradient}><stop stopColor="#e9e5d8"/><stop offset=".5" stopColor="#c6f449"/><stop offset="1" stopColor="#66715b"/></linearGradient></defs>{Array.from({length: 26}, (_, i) => <path key={i} d={`M ${310+i*2} ${85+i*2} C ${550-i*2} ${110+i*3}, ${520-i*3} ${330+i}, ${370-i} ${480-i} S ${100+i*2} ${420-i*2}, ${140+i*2} ${270-i} S ${160+i*2} ${80+i*3}, ${310+i*2} ${85+i*2}`} fill="none" stroke={`url(#${gradient})`} strokeWidth={i % 4 === 0 ? 2 : .7}/> )}</svg>;
}
class SceneBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
 state = {failed: false};
 static getDerivedStateFromError() {return {failed: true};}
 render() {return this.state.failed ? <StaticOrganism/> : this.props.children;}
}
export default function Scene({reduced, level, intent = 0}: {reduced: boolean; level?: {current:number}; intent?:number}) {
 const host = useRef<HTMLDivElement>(null);
 const [visible, setVisible] = useState(false), [awake, setAwake] = useState(!document.hidden), [failed, setFailed] = useState(false);
 useEffect(() => {
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {rootMargin: '80px'});
  if (host.current && observer) observer.observe(host.current);
  if (!observer) setVisible(true);
  const onVisibility = () => setAwake(!document.hidden);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {observer?.disconnect(); document.removeEventListener('visibilitychange', onVisibility);};
 }, []);
 return <div className="scene" ref={host} aria-hidden="true"><SceneBoundary>{reduced || failed || !visible ? <StaticOrganism/> : <Suspense fallback={<StaticOrganism/>}><Organism active={awake && visible} level={level} intent={intent} onFailure={() => setFailed(true)}/></Suspense>}</SceneBoundary></div>;
}

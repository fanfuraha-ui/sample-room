import * as store from '../data/store.js';
import { useData } from '../ui/useData.js';
import Workspace from '../ui/Workspace.jsx';

export default function StyleRoom({ id, actor }) {
  const style = useData(() => store.getStyle(id), [id]);
  if (!style) return <div className="page faint">Loading…</div>;
  return <Workspace key={style.id} style={style} role="exporter" actor={actor} />;
}

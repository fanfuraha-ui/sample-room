import { useEffect, useState } from 'react';
import * as store from '../data/store.js';

/** Runs an async loader and re-runs it whenever the data store changes. */
export function useData(loader, deps = []) {
  const [data, setData] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => store.subscribe(() => setTick((t) => t + 1)), []);
  useEffect(() => { let on = true; loader().then((d) => on && setData(d)); return () => { on = false; }; /* eslint-disable-next-line */ }, [tick, ...deps]);
  return data;
}

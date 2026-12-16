import { TILE, fitView, tilesFor, worldPx, type MapView } from "@apex/core";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SAT_CREDIT, TILE_CREDIT, tileSrc } from "./ActivityViz";
import "./liveRoute.css";

/* The live map while a run, ride or walk is being recorded: dark street tiles, the route so far in orange, where the
   athlete is now with how sure the GPS is, and the start. It follows the athlete, or shows the whole route. */

/** The box's width and height, kept up to date. */
function useSize<T extends HTMLElement>(): [React.RefObject<T>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize([el.clientWidth, el.clientHeight]);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size[0], size[1]];
}

/** Metres per screen pixel at a latitude and zoom, on 256-pixel tiles. */
const metresPerPx = (lat: number, z: number) => (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;

export function LiveRouteMap({ route, here, accuracy, follow, paused, satellite = false, children }: {
  route: [number, number][];
  here: [number, number] | null;
  /** Metres, from the phone. */
  accuracy: number | null;
  /** True: centred on the athlete at street level. False: the whole route fits. */
  follow: boolean;
  paused?: boolean;
  /** Satellite pictures instead of the dark street map (only when a provider is set up). */
  satellite?: boolean;
  children?: ReactNode;
}) {
  const [box, width, height] = useSize<HTMLDivElement>();
  const [failed, setFailed] = useState(0);
  const drawn = useMemo(() => {
    const pts = here ? [...route, here] : route;
    if (!pts.length || width < 40 || height < 40) return null;
    let view: MapView;
    if (follow || pts.length < 2) {
      const z = 16;
      const [cx, cy] = worldPx(pts.at(-1)![0], pts.at(-1)![1], z);
      // The athlete sits a little above the middle, so the stats panel never covers them.
      view = { zoom: z, left: cx - width / 2, top: cy - height * 0.42, width, height };
    } else {
      const fit = fitView(pts, width, height * 0.62, 36, 17);
      view = { ...fit, height, top: fit.top - height * 0.1 };
    }
    // Everything is drawn once in a layer fixed to the world (origin at the start's tile), and only the layer
    // moves as the athlete does, so tiles, route and dot glide together.
    const [ax, ay] = worldPx(pts[0]![0], pts[0]![1], view.zoom);
    const ox = Math.floor(ax / TILE) * TILE;
    const oy = Math.floor(ay / TILE) * TILE;
    const at = (la: number, ln: number) => { const [x, y] = worldPx(la, ln, view.zoom); return [x - ox, y - oy] as const; };
    const line = route.map(([la, ln]) => at(la, ln));
    const d = line.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
    const me = here ? at(here[0], here[1]) : null;
    const accPx = here && accuracy ? Math.min(160, accuracy / metresPerPx(here[0], view.zoom)) : 0;
    const tiles = tilesFor(view).map((t) => ({ ...t, x0: t.left + view.left - ox, y0: t.top + view.top - oy }));
    return { zoom: view.zoom, shift: [ox - view.left, oy - view.top] as const, tiles, d, start: line[0] ?? null, me, accPx };
  }, [route, here, accuracy, follow, width, height]);

  return (
    <div ref={box} className={`lr-map ${satellite ? "sat" : ""}`} aria-label="Live map">
      {drawn && (
        <div key={`${drawn.zoom}-${follow}`} className="lr-layer" style={{ transform: `translate(${drawn.shift[0].toFixed(1)}px, ${drawn.shift[1].toFixed(1)}px)` }}>
          {failed < 3 && drawn.tiles.map((t) => (
            <img key={`${satellite}-${t.z}-${t.x}-${t.y}-${t.x0}`} src={tileSrc(t, true, satellite)} alt="" width={TILE} height={TILE} decoding="async" draggable={false}
              style={{ left: t.x0, top: t.y0 }} onError={() => setFailed((n) => n + 1)} />
          ))}
          <svg className="lr-svg" width="1" height="1" aria-hidden>
            {drawn.d && <>
              <path d={drawn.d} fill="none" stroke="#0D0F13" strokeOpacity=".75" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              <path d={drawn.d} fill="none" stroke="var(--act)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            </>}
            {drawn.start && route.length > 1 && <circle cx={drawn.start[0]} cy={drawn.start[1]} r="6" fill="#0D0F13" stroke="#FFFFFF" strokeWidth="2.5" />}
            {drawn.me && (
              <g style={{ transform: `translate(${drawn.me[0].toFixed(1)}px, ${drawn.me[1].toFixed(1)}px)` }} className={`lr-me ${paused ? "paused" : ""}`}>
                {drawn.accPx > 12 && <circle r={drawn.accPx} className="lr-acc" />}
                <circle r="18" className="lr-pulse" />
                <circle r="9" className="lr-dot" />
              </g>
            )}
          </svg>
        </div>
      )}
      <div className="lr-grid" aria-hidden />
      {!drawn && <div className="lr-wait"><span className="lr-radar" aria-hidden /></div>}
      {children}
      {drawn && failed < 3 && <span className="lr-credit">{satellite ? SAT_CREDIT : TILE_CREDIT}</span>}
    </div>
  );
}

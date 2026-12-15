/** The four corner marks of a camera viewfinder. */
export function Brackets() {
  return <span className="fsx-brackets" aria-hidden="true"><i /><i /><i /><i /></span>;
}

/** A drawn barcode, as a guide for where the code goes when there's no live camera. */
export function BarcodeGuide() {
  const bars = [3, 1, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 1, 3];
  let x = 10;
  return (
    <svg className="fsx-label fsx-barcode" viewBox="0 0 160 110" aria-hidden="true">
      <rect x="2" y="2" width="156" height="106" rx="10" fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="2" />
      {bars.map((w, i) => { const r = <rect key={i} x={x} y="16" width={w * 1.6} height="66" fill="currentColor" fillOpacity={i % 2 ? 0 : 0.8} />; x += w * 1.6 + 1.2; return r; })}
      <rect x="22" y="90" width="116" height="7" rx="3" fill="currentColor" fillOpacity=".45" />
    </svg>
  );
}

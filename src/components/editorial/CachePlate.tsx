// One tile is one token, split into its key and value. Four plates of eight.
// Unit vectors on the plate are (49, 22.5) and (−68, 31.25).
const tiles = Array.from({ length: 8 }, (_, i) => ({
  x: (i % 4) * 49 - Math.floor(i / 4) * 68,
  y: (i % 4) * 22.5 + Math.floor(i / 4) * 31.25,
}));
export const layers = [
  { x: 209, y: 216 },
  { x: 239, y: 156 },
  { x: 269, y: 96 },
  { x: 299, y: 9 },
];

export function Plate({ block, scene }: { block: number; scene: number }) {
  const warm = block < (scene === 3 ? 1 : 3);
  const { x, y } = layers[block];
  const hash = scene === 2;
  const dy = scene === 4 && warm ? 13 : scene === 3 && (block === 1 || block === 2) ? -27 : 0;
  return (
    <g
      className={warm ? 'plate warm' : 'plate compute'}
      style={{ transform: `translate(${x}px, ${y + dy}px)` }}
    >
      <path d="M-136 66 60 156 196 93v9L60 165-136 75Z" fill="var(--plate-edge)" />
      <path d="m-136 62.5 196 90v19l-196-90Z" fill="var(--plate-front)" />
      <path d="M60 152.5 196 90v19L60 171.5Z" fill="var(--plate-side)" />
      <path d="M-136 62.5 0 0 196 90 60 152.5Z" fill="var(--plate-seam)" />
      <g transform="matrix(1 .4592 0 1 -136 62.5)">
        <path d="M0 15.5H196M0 18H196" stroke="var(--plate-edge)" strokeWidth=".75" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${49 * i} 0)`}>
            <rect x="6" y="5" width="36" height="5" rx=".8" fill="var(--plate-side)" />
            <path
              d="M9 6v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3"
              stroke="var(--plate-lit)"
              strokeWidth="1.35"
            />
            <path d="M.5 1V14" stroke="var(--plate-edge)" />
          </g>
        ))}
      </g>
      <g transform="matrix(1 -.4596 0 1 60 152.5)">
        <path d="M0 16H136" stroke="var(--plate-edge)" />
        <path d="M5 4H67V12H5Z" fill="url(#cover-stripes)" />
        <rect x="105" y="2" width="25" height="13" rx="1" fill="var(--plate-lit)" />
        <text x="117" y="12.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--plate-edge)">
          {hash ? 'H' : 'B'}
          {block}
        </text>
      </g>
      {tiles.map((tile, i) => {
        const changed = scene === 3 && block === 1 && i === 5;
        const tail = scene === 1 && block === 3 && i < 5;
        return (
          <g
            key={i}
            className={changed ? 'changed' : ''}
            style={{ transform: `translate(${tile.x}px, ${tile.y - (changed ? 5 : 0)}px)` }}
          >
            <use href="#cover-token" />
            {tail && <path d="m0-3 42 19.3-61 28-42-19.4Z" fill="url(#cover-match-stripes)" />}
            {changed && (
              <text x="-10" y="29" textAnchor="middle" fill="white" fontSize="19" fontWeight="800">
                Δt
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

export function Token() {
  return (
    <g id="cover-token">
      <path d="M-66 31-19 52.6 47 22.3v-7L-19 45.6-66 24Z" fill="var(--plate-side)" />
      <path d="m-66 24 47 21.6v7L-66 31Z" fill="var(--plate-front)" />
      <path
        d="M-66 24 0-6.3 47 15.3-19 45.6Z"
        fill="var(--plate-top)"
        stroke="var(--plate-lit)"
        strokeWidth=".85"
      />
      <g transform="matrix(1 .4592 -1 .4592 0 -6.3)">
        <path d="M3 3H44V63H3Z" fill="none" stroke="var(--plate-line)" strokeWidth=".9" />
        <path d="M7 7H40V31H7ZM7 35H40V59H7Z" fill="var(--plate-shade)" />
        <path
          d="M10 11H37M10 15H37M10 19H37M10 23H37M10 27H37M10 39H37M10 43H37M10 47H37M10 51H37M10 55H37"
          stroke="var(--plate-line)"
          strokeWidth=".8"
        />
      </g>
    </g>
  );
}

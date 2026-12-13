const heights = [12, 22, 16, 31, 26, 44];

export default function ChapterStamp({ part }: { part: number }) {
  return (
    <svg
      className="stamp"
      width="84"
      height="68"
      viewBox="0 0 88 70"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="1.45"
      aria-hidden="true"
    >
      {part === 0 && (
        <g>
          {[28, 15, 2].map((y, i) => (
            <g key={y} transform={`translate(0 ${y})`}>
              <path fill="var(--stamp-shadow)" d="M7 19 44 37 81 19v4L44 41 7 23Z" />
              <path fill={i === 2 ? 'var(--stamp-paper)' : 'var(--stamp-pale)'} d="m7 19 37-18 37 18-37 18Z" />
            </g>
          ))}
          <path d="m20 15 37 18M31 9l37 18M20 27 57 9M31 33l37-18" strokeWidth=".9" />
          <path d="m44 21 13-6 11 5-13 6Z" fill="currentColor" />
        </g>
      )}
      {part === 1 && (
        <g>
          {[0, 1, 2, 3, 4].map((row) =>
            Array.from({ length: 5 }, (_, col) => (
              <rect
                key={col}
                width="9"
                height="9"
                x={15 + 12 * col}
                y={6 + 12 * row}
                rx="1.3"
                stroke={col > row ? 'var(--stamp-shadow)' : 'currentColor'}
                fill={col === row ? 'currentColor' : col > row ? 'none' : 'var(--stamp-pale)'}
              />
            )),
          )}
        </g>
      )}
      {part === 2 && (
        <g>
          <path d="M15 34H28V17H66M28 34V54H66M46 17V32H66" />
          {[
            [5, 29],
            [35, 12],
            [35, 49],
            [63, 12],
            [63, 27],
            [63, 49],
          ].map(([x, y], i) => (
            <rect
              key={i}
              x={x}
              y={y}
              width={17}
              height={10}
              rx={2}
              fill={i === 0 || i === 1 || i === 4 ? 'currentColor' : 'var(--stamp-paper)'}
            />
          ))}
        </g>
      )}
      {part === 3 && (
        <g>
          {[42, 26, 10].map((y, i) => (
            <g key={y} transform={`translate(${7 + i * 6} ${y})`}>
              <path d={`M0 4 L${70 - i * 12} 4v14H0Z`} fill={i === 2 ? 'currentColor' : 'var(--stamp-pale)'} />
              <path d={`M0 4l7-5h${70 - i * 12}l-7 5Z`} fill="var(--stamp-paper)" />
              <path d={`M${70 - i * 12} 4l7-5v14l-7 5Z`} fill="var(--stamp-shadow)" />
              <path d="M6 11h6m4 0h2m6 0h14" stroke={i === 2 ? 'var(--stamp-paper)' : 'currentColor'} />
            </g>
          ))}
        </g>
      )}
      {part === 4 && (
        <g>
          <path d="M18 35h12C47 35 35 9 53 9h11M30 35h34M30 35C47 35 35 61 53 61h11" />
          <circle cx="14" cy="35" r="8" fill="currentColor" />
          {[9, 35, 61].map((y, i) => (
            <g key={y}>
              <path d={`M57 ${y - 3}l4 3-4 3`} />
              <rect
                x="64"
                y={y - 7}
                width="17"
                height="14"
                rx="2"
                fill={i === 1 ? 'currentColor' : 'var(--stamp-pale)'}
              />
            </g>
          ))}
        </g>
      )}
      {part === 5 && (
        <g>
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x={25 - i * 8}
              y={7 + i * 8}
              width="53"
              height="39"
              rx="3"
              fill={i === 2 ? 'var(--stamp-paper)' : 'var(--stamp-pale)'}
            />
          ))}
          <path d="M9 33h53M15 28h1m4 0h1m4 0h1m1 13-7 6 7 6m17-12 7 6-7 6m-6-15-5 18" />
        </g>
      )}
      {part === 6 && (
        <g>
          <path d="M19 42A26 26 0 0 1 57 12l4 3m-11 1 11-1-3-10M69 28A26 26 0 0 1 31 58l-4-3m11-1-11 1 3 10" />
          <path d="m44 21 14 7v14l-14 7-14-7V28Z" fill="var(--stamp-pale)" />
          <path d="m44 35 14-7v14l-14 7Z" fill="currentColor" />
          <path d="M30 28l14 7v14" />
        </g>
      )}
      {part === 7 && (
        <g>
          {heights.map((h, i) => (
            <rect
              key={i}
              x={11 + i * 11.5}
              y={60 - h}
              width="8"
              height={h}
              fill={i === 5 ? 'currentColor' : 'var(--stamp-pale)'}
            />
          ))}
          <path d="M5 60h77M12 34l15-14 11 4 12-13 10 3L74 3m-9 0h9v8" />
        </g>
      )}
    </svg>
  );
}

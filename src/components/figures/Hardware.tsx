type Device = 'nvme' | 'gpu' | 'nic';

// One projection and palette for the devices in the storage and billing diagrams.
export default function Hardware({ device }: { device: Device }) {
  return (
    <svg
      className="hardware"
      viewBox="0 0 112 90"
      width="112"
      height="90"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth={1.45}
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="m6 64 46-23 54 25-47 23Z" fill="currentColor" opacity=".1" stroke="none" />
      {device === 'nvme' ? (
        [34, 19, 4].map((dy, i) => (
          <g key={dy} transform={'translate(0 ' + dy + ')'}>
            <path d="M6 21 55 43 106 21V31L55 54 6 31Z" fill="var(--deck)" />
            <path d="m55 43 51-22v10L55 54Z" fill="currentColor" opacity=".23" />
            <path d="M6 21 55 0 106 21 55 43Z" fill="var(--bg-surface)" />
            <path d="m11 29 3 1m4 2 1.5.7m6 2.8L50 46.7" />
            {[0, 1, 2, 3].map((j) => (
              <path key={j} d={`M${63 + j * 10} ${43 - j * 4.4}l6-2.6`} />
            ))}
            {i === 2 && (
              <g>
                <path fill="var(--deck)" d="m27 21 28-12 29 12-29 12Z" />
                <path d="m39 21 16-7 16 7-16 7Z" fill="currentColor" />
              </g>
            )}
          </g>
        ))
      ) : (
        <g>
          <path d="M6 43 54 20l52 24v13L58 80 6 56Z" fill="var(--deck)" />
          <path d="M6 43 54 20l52 24L58 67Z" fill="var(--bg-surface)" />
          <path d="m58 67 48-23v13L58 80Z" fill="currentColor" opacity=".35" />
          <path d="M58 67V80m8-11 34-16" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path d={`M${11 + 6 * i} ${50 + i * 2.8}l2 1`} key={i} strokeWidth="2" />
          ))}
          {device === 'gpu' ? (
            <>
              <path d="M15 34 54 16 97 35v8L58 61 15 42Z" fill="var(--deck)" />
              <path d="M15 34 54 16 97 35 58 53Z" fill="var(--bg-surface)" />
              <path d="M25 30 55 16l32 14v6L57 50 25 36Z" fill="currentColor" />
              <path d="M25 30 55 16 87 30 57 44Z" fill="var(--deck)" />
              {Array.from({ length: 7 }, (_, i) => (
                <path d={`M${29 + 4 * i} ${28 - i * 1.84}l32 14`} key={i} />
              ))}
              <path d="M53 53v4m-6-6v3m-6-6v3m-6-6v3M74 49l19-9" />
            </>
          ) : (
            <>
              <path d="M22 30 55 15l35 16v11L57 57 22 41Z" fill="var(--deck)" />
              <path d="M22 30 55 15 90 31 57 46Z" fill="var(--bg-surface)" />
              <path d="m34 29 20-9 25 11-21 9Z" fill="var(--deck)" />
              <path d="M57 46 90 31v11L57 57Z" fill="currentColor" />
              <path d="M63 48l8-4m5-2 8-4" stroke="var(--bg-surface)" strokeWidth="3" />
              <path d="M24 36l24 11m-6-16 13-6 16 7" />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

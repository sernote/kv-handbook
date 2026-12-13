interface Props {
  count: number;
  edit?: number;
  onChange?: (value: number) => void;
}

/** One cell per input token. A separate range + stepper provides the keyboard path. */
export default function TokenRibbon({ count, edit, onChange }: Props) {
  function select(e: React.PointerEvent<HTMLDivElement>) {
    if (!onChange || edit === -1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - rect.left) * count) / rect.width);
    onChange(Math.max(0, Math.min(i, count - 1)));
  }

  return (
    <div
      aria-hidden="true"
      className="token-ribbon"
      data-draggable={!!onChange && edit !== -1}
      onPointerDown={(e) => {
        if (!onChange || edit === -1) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        select(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) select(e);
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          data-cell={edit === undefined || edit < 0 ? 'same' : i === edit ? 'edit' : i < edit ? 'prefix' : 'same'}
        />
      ))}
    </div>
  );
}

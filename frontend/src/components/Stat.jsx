export default function Stat({ label, value, tone, note }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <b className={tone || ''}>{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

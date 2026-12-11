const LABEL = { healthy: 'Healthy', warning: 'Needs attention', faulty: 'Faulty' };
export default function StatusBadge({ status }) {
  return <span className={`badge ${status}`}>{LABEL[status] || status}</span>;
}

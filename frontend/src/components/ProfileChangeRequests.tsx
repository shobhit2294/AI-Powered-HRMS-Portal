import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { ProfileChangeRequest } from '../types';
import { Badge, Button, Card, EmptyState, ErrorMessage, Loading } from './ui';

export function ProfileChangeRequests({ isHr }: { isHr: boolean }) {
  const [items, setItems] = useState<ProfileChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try { setItems(await api.profileChangeRequests(isHr ? 'pending' : undefined)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load profile change requests.'); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener('hrms:profile-requests-updated', refresh);
    return () => window.removeEventListener('hrms:profile-requests-updated', refresh);
  }, [isHr]);

  async function review(item: ProfileChangeRequest, action: 'approve' | 'reject') {
    const note = action === 'reject' ? window.prompt('Add a note for the employee (optional):') : '';
    if (action === 'reject' && note === null) return;
    setError('');
    try { await api.reviewProfileChangeRequest(item.id, action, note ?? ''); await load(); window.dispatchEvent(new Event('hrms:profile-requests-updated')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not review this profile change.'); }
  }

  return <Card className="table-card profile-change-requests-card">
    <div className="table-toolbar"><div className="table-title"><span className="toolbar-icon">PR</span><div><strong>{isHr ? 'Profile change requests' : 'My profile change requests'}</strong><span>{items.length} {isHr ? 'awaiting HR review' : 'requests'}</span></div></div></div>
    {error && <ErrorMessage message={error} />}
    {loading ? <Loading /> : items.length ? <div className="table-scroll"><table><thead><tr>{isHr && <th>Employee</th>}<th>Field</th><th>Requested value</th><th>Reason</th><th>Status</th>{isHr && <th>Actions</th>}{!isHr && <th>HR note</th>}</tr></thead><tbody>{items.map(item => <tr key={item.id}>{isHr && <td>{item.employee_name}<span className="table-sub">{item.employee_no}</span></td>}<td>{item.field_name === 'date_of_birth' ? 'Date of birth' : 'Full name'}</td><td>{item.requested_value}</td><td>{item.reason || '—'}</td><td><Badge tone={item.status === 'approved' ? 'green' : item.status === 'pending' ? 'amber' : 'red'}>{item.status}</Badge></td>{isHr && <td><div className="row-actions"><Button onClick={() => void review(item, 'approve')}>Approve</Button><Button variant="secondary" onClick={() => void review(item, 'reject')}>Reject</Button></div></td>}{!isHr && <td>{item.review_note || item.reviewed_by_name || '—'}</td>}</tr>)}</tbody></table></div> : <EmptyState title={isHr ? 'No profile requests waiting' : 'No profile change requests'} detail={isHr ? 'Name and birth-date requests will appear here for HR review.' : 'Requests for a name or birth-date change will appear here.'} />}
  </Card>;
}

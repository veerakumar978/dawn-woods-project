import React, { useEffect, useState } from 'react';
import { api } from '../../shared/api';

export default function SupportReviewsView({ refreshTick }) {
  const [reviews, setReviews] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [replyText, setReplyText] = useState({});

  const loadAll = async () => {
    try {
      const [rev, tix] = await Promise.all([api.getReviews(), api.getTickets()]);
      setReviews(rev);
      setTickets(tix);
    } catch {
      // handled by api client
    }
  };

  useEffect(() => {
    loadAll();
  }, [refreshTick]);

  const handleReviewStatus = async (id, status) => {
    await api.moderateReview(id, status);
    loadAll();
  };

  const handleReplyTicket = async (id, status) => {
    await api.replyTicket(id, status, replyText[id] || 'Resolved by Dawn Woods Support.');
    loadAll();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header">
          <span className="card-title">Customer Support Tickets & Complaints ({tickets.length})</span>
        </div>
        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Subject & Category</th>
                <th>Message</th>
                <th>Status</th>
                <th>Admin Reply & Action</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', color: '#64748B' }}>No support tickets yet.</td></tr>
              ) : tickets.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.userName}</strong>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{t.userRole} {t.orderNumber ? `· ${t.orderNumber}` : ''}</div>
                  </td>
                  <td>
                    <strong>{t.subject}</strong>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{t.category}</div>
                  </td>
                  <td style={{ maxWidth: '260px', fontSize: '12px' }}>{t.message}</td>
                  <td><span className={`badge ${t.status === 'resolved' ? 'badge-success' : 'badge-warning'}`}>{t.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        className="search-input"
                        placeholder={t.adminReply || 'Type reply...'}
                        value={replyText[t.id] ?? ''}
                        onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                      />
                      <button className="btn btn-primary btn-sm" onClick={() => handleReplyTicket(t.id, 'resolved')}>
                        Resolve
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Product Reviews Moderation ({reviews.length})</span>
        </div>
        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Rating</th>
                <th>Comment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reviews.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', color: '#64748B' }}>No customer reviews submitted yet.</td></tr>
              ) : reviews.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.customerName}</strong></td>
                  <td><span style={{ color: '#D97706', fontWeight: 700 }}>★ {r.rating}</span></td>
                  <td style={{ maxWidth: '300px' }}>{r.comment}</td>
                  <td><span className="badge badge-info">{r.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button className="btn btn-primary btn-sm" onClick={() => handleReviewStatus(r.id, 'approved')}>Approve</button>
                      <button className="btn btn-outline btn-sm" onClick={() => handleReviewStatus(r.id, 'rejected')}>Reject</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ORG_MEMBER_ROLES,
  type OrgMembership,
  type OrgMemberRole,
} from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { inviteMember, listMembers, removeMember, setMemberRole } from '../../console/console-api';
import {
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consoleMetricLabelStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

const STATUS_LABELS: Record<string, string> = {
  invited: 'Invited',
  active: 'Active',
  suspended: 'Suspended',
  removed: 'Removed',
};

const ConsoleStaffPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading staff…');
  const [members, setMembers] = useState<OrgMembership[]>([]);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgMemberRole>('front_desk');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();
  const [rowBusy, setRowBusy] = useState<string>();

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => listMembers(token, orgId));
      setMembers(rows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load staff.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const invite = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!orgId) {
        return;
      }
      if (!email.trim()) {
        setFormMsg('Email is required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) =>
          inviteMember(token, { organizationId: orgId, email: email.trim().toLowerCase(), role }),
        );
        setEmail('');
        setFormMsg('Invitation sent.');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not invite member.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, email, load, orgId, role],
  );

  const changeRole = useCallback(
    async (membershipId: string, nextRole: OrgMemberRole) => {
      setRowBusy(membershipId);
      try {
        await authorizedRequest((token) => setMemberRole(token, membershipId, nextRole));
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not update role.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load],
  );

  const remove = useCallback(
    async (membershipId: string) => {
      setRowBusy(membershipId);
      try {
        await authorizedRequest((token) => removeMember(token, membershipId));
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not remove member.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load],
  );

  const seatCount = organization?.seatCount ?? members.length;

  return (
    <ConsoleLayout
      title="Staff & seats"
      eyebrow="Team"
      description="Invite staff to seats and manage their roles. Seats are billed per plan."
      actions={<span style={seatBadgeStyle}>{seatCount} seat{seatCount === 1 ? '' : 's'} used</span>}
    >
      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Invite a staff member</h2>
        <form onSubmit={invite} style={formStyle}>
          <label style={{ ...fieldStyle, flex: 2 }}>
            <span style={consoleMetricLabelStyle}>Work email</span>
            <input
              style={consoleInputStyle}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>Role</span>
            <select
              style={consoleInputStyle}
              value={role}
              onChange={(e) => setRole(e.target.value as OrgMemberRole)}
            >
              {ORG_MEMBER_ROLES.map((value) => (
                <option key={value} value={value}>
                  {formatRole(value)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} style={consolePrimaryButtonStyle}>
            {busy ? 'Sending…' : 'Send invite'}
          </button>
        </form>
        {formMsg && <p style={{ ...mutedStyle, marginTop: 10 }}>{formMsg}</p>}
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Staff</h2>
        {state === 'loading' && <p style={mutedStyle}>{message}</p>}
        {state === 'error' && (
          <p style={errorStyle} role="alert">
            {message}{' '}
            <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
              Retry
            </button>
          </p>
        )}
        {state === 'ready' &&
          (members.length === 0 ? (
            <p style={mutedStyle}>No staff yet. Invite your first team member above.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Email</th>
                  <th style={thStyle}>Role</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const disabled = rowBusy === member.id || member.status === 'removed';
                  return (
                    <tr key={member.id}>
                      <td style={tdStyle}>{member.email}</td>
                      <td style={tdStyle}>
                        <select
                          style={rowSelectStyle}
                          value={member.role}
                          disabled={disabled}
                          onChange={(e) => void changeRole(member.id, e.target.value as OrgMemberRole)}
                        >
                          {ORG_MEMBER_ROLES.map((value) => (
                            <option key={value} value={value}>
                              {formatRole(value)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={tdStyle}>{STATUS_LABELS[member.status] ?? member.status}</td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => void remove(member.id)}
                          style={removeButtonStyle}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleStaffPage;

function formatRole(role: OrgMemberRole): string {
  return role
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  flex: 1,
  minWidth: 160,
};
const seatBadgeStyle: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#1F6E43',
  fontSize: 13,
  fontWeight: 800,
};
const mutedStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#6B746C' };
const errorStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#8A2318', fontWeight: 600 };
const inlineButtonStyle: CSSProperties = {
  border: 'none',
  background: 'none',
  color: '#1F6E43',
  fontWeight: 800,
  cursor: 'pointer',
  textDecoration: 'underline',
};
const tableStyle: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 14 };
const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '8px 10px',
  borderBottom: '2px solid #E3E8E1',
  fontSize: 12,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
  color: '#6B746C',
};
const tdStyle: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid #EDF1EC' };
const rowSelectStyle: CSSProperties = {
  minHeight: 32,
  padding: '4px 8px',
  border: '1px solid #C7D0C5',
  borderRadius: 6,
  fontSize: 13,
};
const removeButtonStyle: CSSProperties = {
  minHeight: 30,
  padding: '4px 10px',
  border: '1px solid #D8B4B0',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#8A2318',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
};

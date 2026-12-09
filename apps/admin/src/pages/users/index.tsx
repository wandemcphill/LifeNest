import { useCallback, useEffect, useState } from 'react';
import {
  adminApiForToken,
  requireAdminApiList,
  type AdminUserProfileRecord,
} from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  CopyableId,
  StatusBadge,
  formatWhen,
  humanizeStatus,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { RefreshSessionDto } from '../../types/admin-api';

const UsersPage: GuardedAdminPage = () => {
  const { authorizedRequest, session: currentSession } = useAdminAuth();
  const [profiles, setProfiles] = useState<AdminUserProfileRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedUserId, setSelectedUserId] = useState<string>();
  const [sessions, setSessions] = useState<RefreshSessionDto[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [confirmRevoke, setConfirmRevoke] = useState<{ userId: string; deviceId?: string }>();

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const next = await authorizedRequest((token) =>
        adminApiForToken(token).users.list().then((rows) =>
          requireAdminApiList<AdminUserProfileRecord>(rows, 'User profile list'),
        ),
      );
      setProfiles(next);
    } catch (caught) {
      setProfiles([]);
      setError(messageFromUnknown(caught, 'User profiles could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  const loadSessions = useCallback(
    async (userId: string) => {
      setSessionsLoading(true);
      setSessionsError(undefined);
      try {
        const next = await authorizedRequest((token) =>
          adminApiForToken(token)
            .auth.listUserSessions(userId)
            .then((rows) => requireAdminApiList<RefreshSessionDto>(rows, 'User session list')),
        );
        setSessions(next);
      } catch (caught) {
        setSessions([]);
        setSessionsError(messageFromUnknown(caught, 'User sessions could not be loaded.'));
      } finally {
        setSessionsLoading(false);
      }
    },
    [authorizedRequest],
  );

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  async function selectUser(userId: string) {
    setSelectedUserId(userId);
    setNotice(undefined);
    setActionError(undefined);
    await loadSessions(userId);
  }

  async function revokeSessions(userId: string, deviceId?: string) {
    setBusy(deviceId ? `device:${deviceId}` : 'all');
    setActionError(undefined);
    setNotice(undefined);
    try {
      const result = await authorizedRequest((token) =>
        adminApiForToken(token).auth.revokeUserSessions(userId, deviceId),
      );
      setNotice(
        deviceId
          ? `Revoked ${result.revokedCount} session(s) for device ${deviceId}.`
          : `Revoked ${result.revokedCount} session(s) for user ${userId}.`,
      );
      await loadSessions(userId);
    } catch (caught) {
      setActionError(messageFromUnknown(caught, 'Sessions could not be revoked.'));
    } finally {
      setBusy(undefined);
      setConfirmRevoke(undefined);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = query
    ? profiles.filter((p) =>
        [p.id, p.displayName, p.role, p.district].filter(Boolean).join(' ').toLowerCase().includes(query),
      )
    : profiles;

  const selectedProfile = profiles.find((p) => p.id === selectedUserId);

  return (
    <AdminPage
      title="Users & Sessions"
      description="Inspect member profiles and revoke active refresh sessions or specific trusted devices."
      actions={
        <AdminButton disabled={loading} onClick={() => void loadProfiles()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminPanel>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <input
            className="ln-input"
            style={{ width: 'min(100%, 340px)', minHeight: 36 }}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by user ID, display name, role, or district..."
            aria-label="Search user profiles"
          />
          <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
            {returnedLabel(filtered.length, 'profiles')}
          </span>
        </div>
      </AdminPanel>

      {loading && profiles.length === 0 ? (
        <AdminState title="Loading profiles" detail="Waiting for the users API." />
      ) : null}

      {!loading && !error && filtered.length === 0 ? (
        <AdminState title="No matching profiles" detail="No user profiles matched the current search." />
      ) : null}

      {filtered.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>District</th>
                  <th>Sessions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((profile) => {
                  const selected = selectedUserId === profile.id;
                  return (
                    <tr key={profile.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{textOrMissing(profile.displayName)}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {profile.id}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={profile.role === 'admin' ? 'hold' : 'neutral'} label={humanizeStatus(profile.role)} />
                      </td>
                      <td>{textOrMissing(profile.district)}</td>
                      <td>
                        <AdminButton
                          size="sm"
                          tone={selected ? 'selected' : 'default'}
                          onClick={() => void selectUser(profile.id)}
                        >
                          {selected ? 'Selected' : 'View sessions'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {selectedUserId ? (
              <AdminPanel
                title={selectedProfile?.displayName || selectedUserId}
                meta={selectedUserId === currentSession?.user.id ? 'This is your current operator account' : `User ID: ${selectedUserId}`}
                actions={
                  <AdminButton
                    size="sm"
                    variant="danger"
                    disabled={Boolean(busy)}
                    onClick={() => setConfirmRevoke({ userId: selectedUserId })}
                  >
                    {busy === 'all' ? 'Revoking...' : 'Revoke all sessions'}
                  </AdminButton>
                }
              >
                {sessionsLoading ? (
                  <AdminState title="Loading sessions" detail="Retrieving refresh sessions for this account." />
                ) : null}
                {sessionsError ? <AdminAlert tone="error" message={sessionsError} /> : null}
                {!sessionsLoading && !sessionsError && sessions.length === 0 ? (
                  <AdminState title="No sessions returned" detail="This user has no recorded refresh sessions." />
                ) : null}

                {sessions.length > 0 ? (
                  <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        style={{
                          padding: 12,
                          border: '1px solid var(--ln-border)',
                          borderRadius: 8,
                          background: '#FAFBF9',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <CopyableId value={session.id} />
                          <StatusBadge
                            status={session.active ? 'active' : 'revoked'}
                            label={session.active ? 'Active' : 'Inactive'}
                          />
                        </div>
                        <div style={{ marginTop: 8, fontSize: 12, color: 'var(--ln-ink-secondary)', display: 'grid', gap: 3 }}>
                          <div>
                            Device: <span className="ln-mono">{textOrMissing(session.deviceId)}</span>
                          </div>
                          <div>Created: {formatWhen(session.createdAt)}</div>
                          <div>Last used: {formatWhen(session.lastUsedAt)}</div>
                          <div>Expires: {formatWhen(session.expiresAt)}</div>
                          {session.revokedAt ? <div>Revoked: {formatWhen(session.revokedAt)}</div> : null}
                        </div>
                        {session.deviceId && session.active ? (
                          <div style={{ marginTop: 10 }}>
                            <AdminButton
                              size="sm"
                              variant="danger"
                              disabled={Boolean(busy)}
                              onClick={() =>
                                setConfirmRevoke({ userId: selectedUserId, deviceId: session.deviceId })
                              }
                            >
                              {busy === `device:${session.deviceId}` ? 'Revoking...' : 'Revoke this device'}
                            </AdminButton>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                <div style={{ paddingTop: 14, borderTop: '1px solid var(--ln-border)' }}>
                  <AdminField label="Revoke specific device ID">
                    <DeviceRevokeField
                      disabled={Boolean(busy)}
                      onRevoke={(deviceId) => setConfirmRevoke({ userId: selectedUserId, deviceId })}
                    />
                  </AdminField>
                </div>
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a user"
                detail="Choose a profile on the left to view active refresh sessions and revoke devices."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmRevoke)}
        title={confirmRevoke?.deviceId ? 'Revoke device session?' : 'Revoke all refresh sessions?'}
        detail={
          confirmRevoke
            ? confirmRevoke.deviceId
              ? `This will immediately invalidate refresh sessions on device ${confirmRevoke.deviceId} for user ${confirmRevoke.userId}.`
              : `This will immediately sign out all active devices for user ${confirmRevoke.userId}.${
                  confirmRevoke.userId === currentSession?.user.id
                    ? ' Warning: this is your own currently signed-in operator account.'
                    : ''
                }`
            : ''
        }
        confirmLabel="Revoke sessions"
        destructive
        busy={Boolean(busy)}
        onCancel={() => setConfirmRevoke(undefined)}
        onConfirm={() => {
          if (confirmRevoke) {
            void revokeSessions(confirmRevoke.userId, confirmRevoke.deviceId);
          }
        }}
      />
    </AdminPage>
  );
};

function DeviceRevokeField({
  disabled,
  onRevoke,
}: {
  disabled: boolean;
  onRevoke: (deviceId: string) => void;
}) {
  const [deviceId, setDeviceId] = useState('');
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <input
        className="ln-input ln-mono"
        value={deviceId}
        onChange={(event) => setDeviceId(event.target.value)}
        placeholder="device id"
      />
      <AdminButton
        size="sm"
        variant="danger"
        disabled={disabled || !deviceId.trim()}
        onClick={() => onRevoke(deviceId.trim())}
      >
        Revoke
      </AdminButton>
    </div>
  );
}

UsersPage.requiredRoles = ['admin'];

export default UsersPage;

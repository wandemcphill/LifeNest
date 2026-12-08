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
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { RefreshSessionDto } from '../../types/admin-api';

const UsersPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [profiles, setProfiles] = useState<AdminUserProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedUserId, setSelectedUserId] = useState<string>();
  const [sessions, setSessions] = useState<RefreshSessionDto[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [actionError, setActionError] = useState<string>();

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

  async function revokeSessions(deviceId?: string) {
    if (!selectedUserId) {
      setActionError('Select a user before revoking sessions.');
      return;
    }

    setBusy(deviceId ? `device:${deviceId}` : 'all');
    setActionError(undefined);
    setNotice(undefined);
    try {
      const result = await authorizedRequest((token) =>
        adminApiForToken(token).auth.revokeUserSessions(selectedUserId, deviceId),
      );
      setNotice(
        deviceId
          ? `Revoked ${result.revokedCount} session(s) for device ${deviceId}.`
          : `Revoked ${result.revokedCount} session(s) for user ${selectedUserId}.`,
      );
      await loadSessions(selectedUserId);
    } catch (caught) {
      setActionError(messageFromUnknown(caught, 'Sessions could not be revoked.'));
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Administration"
      title="Users"
      description="Profiles from GET /users and refresh sessions from the auth session routes. This page does not invent users or sessions."
      actions={
        <AdminButton disabled={loading} onClick={() => void loadProfiles()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminPanel title="Profiles" meta="GET /users">
        {loading && profiles.length === 0 ? (
          <AdminState title="Loading profiles" detail="Waiting for the users API." />
        ) : null}
        {!loading && !error && profiles.length === 0 ? (
          <AdminState title="No profiles returned" detail="The users list endpoint returned an empty list." />
        ) : null}
        {profiles.map((profile) => (
          <div key={profile.id} style={{ marginBottom: 12 }}>
            <AdminFacts
              items={[
                { label: 'User', value: textOrMissing(profile.id) },
                { label: 'Display name', value: textOrMissing(profile.displayName) },
                { label: 'Role', value: textOrMissing(profile.role) },
                { label: 'District', value: textOrMissing(profile.district) },
              ]}
            />
            <div style={{ marginTop: 8 }}>
              <AdminButton
                tone={selectedUserId === profile.id ? 'selected' : 'default'}
                onClick={() => void selectUser(profile.id)}
              >
                {selectedUserId === profile.id ? 'Selected' : 'View sessions'}
              </AdminButton>
            </div>
          </div>
        ))}
      </AdminPanel>

      <AdminPanel
        title="Sessions"
        meta={
          selectedUserId
            ? `GET /auth/users/${selectedUserId}/sessions`
            : 'Select a user to load sessions'
        }
      >
        {!selectedUserId ? (
          <AdminState title="No user selected" detail="Choose a profile to list refresh sessions." />
        ) : null}
        {selectedUserId && sessionsLoading ? (
          <AdminState title="Loading sessions" detail="Waiting for the auth session list." />
        ) : null}
        {sessionsError ? <AdminAlert tone="error" message={sessionsError} /> : null}
        {selectedUserId && !sessionsLoading && !sessionsError && sessions.length === 0 ? (
          <AdminState title="No sessions returned" detail="The session list endpoint returned an empty list." />
        ) : null}
        {selectedUserId ? (
          <div style={{ marginBottom: 12 }}>
            <AdminButton disabled={Boolean(busy)} onClick={() => void revokeSessions()}>
              {busy === 'all' ? 'Revoking...' : 'Revoke all sessions'}
            </AdminButton>
          </div>
        ) : null}
        {sessions.map((session) => (
          <div key={session.id} style={{ marginBottom: 12 }}>
            <AdminFacts
              items={[
                { label: 'Session', value: textOrMissing(session.id) },
                { label: 'Device', value: textOrMissing(session.deviceId) },
                { label: 'Active', value: textOrMissing(session.active) },
                { label: 'Created', value: formatWhen(session.createdAt) },
                { label: 'Last used', value: formatWhen(session.lastUsedAt) },
                { label: 'Expires', value: formatWhen(session.expiresAt) },
                { label: 'Revoked', value: formatWhen(session.revokedAt) },
              ]}
            />
            {session.deviceId && session.active ? (
              <div style={{ marginTop: 8 }}>
                <AdminButton
                  disabled={Boolean(busy)}
                  onClick={() => void revokeSessions(session.deviceId)}
                >
                  {busy === `device:${session.deviceId}`
                    ? 'Revoking...'
                    : `Revoke device ${session.deviceId}`}
                </AdminButton>
              </div>
            ) : null}
          </div>
        ))}
        {selectedUserId ? (
          <AdminField label="Or revoke by device id">
            <DeviceRevokeField
              disabled={Boolean(busy)}
              onRevoke={(deviceId) => void revokeSessions(deviceId)}
            />
          </AdminField>
        ) : null}
      </AdminPanel>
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
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input
        value={deviceId}
        onChange={(event) => setDeviceId(event.target.value)}
        style={adminInputStyle}
        placeholder="device id"
      />
      <AdminButton
        disabled={disabled || !deviceId.trim()}
        onClick={() => onRevoke(deviceId.trim())}
      >
        Revoke device
      </AdminButton>
    </div>
  );
}

UsersPage.requiredRoles = ['admin'];

export default UsersPage;

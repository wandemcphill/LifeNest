import { useCallback, useEffect, useRef, useState } from 'react';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  archiveRoomReplay,
  fetchRoomAnalytics,
  fetchRoomDetail,
  listActiveReplays,
  listActiveRooms,
  listDirectoryRooms,
  listRoomReplays,
  processRoomReplay,
  type ActiveRoomRecord,
  type RoomAnalyticsRecord,
  type RoomReplayRecord,
  type LiveRoomRecord,
} from '../../modules/rooms/live-rooms';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminTabs,
  AdminToolbar,
  CopyableId,
  StatusBadge,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };
type RoomsTab = 'directory' | 'active_rooms' | 'active_replays';

export default function RoomsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [tab, setTab] = useState<RoomsTab>('directory');
  const [district, setDistrict] = useState('');
  const districtRef = useRef(district);
  districtRef.current = district;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [activeRooms, setActiveRooms] = useState<SectionResult<ActiveRoomRecord[]>>();
  const [activeReplays, setActiveReplays] = useState<SectionResult<ActiveRoomRecord[]>>();
  const [directory, setDirectory] = useState<SectionResult<LiveRoomRecord[]>>();
  const [selectedRoomId, setSelectedRoomId] = useState<string>();
  const [roomDetail, setRoomDetail] = useState<SectionResult<LiveRoomRecord>>();
  const [roomReplays, setRoomReplays] = useState<SectionResult<RoomReplayRecord[]>>();
  const [analytics, setAnalytics] = useState<SectionResult<RoomAnalyticsRecord>>();
  const [roomLoading, setRoomLoading] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busyReplay, setBusyReplay] = useState<string>();
  const [confirmArchiveReplayId, setConfirmArchiveReplayId] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const scopedDistrict = districtRef.current.trim() || undefined;

    try {
      const next = await authorizedRequest(async (token) => {
        const [rooms, replays, listedRooms] = await Promise.all([
          capture(() => listActiveRooms(token, scopedDistrict)),
          capture(() => listActiveReplays(token, scopedDistrict)),
          capture(() => listDirectoryRooms(token)),
        ]);
        return { rooms, replays, listedRooms };
      });
      setActiveRooms(next.rooms);
      setActiveReplays(next.replays);
      setDirectory(next.listedRooms);
    } catch (error) {
      setActiveRooms(undefined);
      setActiveReplays(undefined);
      setDirectory(undefined);
      setLoadError(messageFromUnknown(error, 'Room data could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadRoom = useCallback(
    async (roomId: string) => {
      setSelectedRoomId(roomId);
      setRoomLoading(true);
      setRoomDetail(undefined);
      setRoomReplays(undefined);
      setAnalytics(undefined);

      try {
        const next = await authorizedRequest(async (token) => {
          const [detail, replays, roomAnalytics] = await Promise.all([
            capture(() => fetchRoomDetail(token, roomId)),
            capture(() => listRoomReplays(token, roomId)),
            capture(() => fetchRoomAnalytics(token, roomId)),
          ]);
          return { detail, replays, roomAnalytics };
        });
        setRoomDetail(next.detail);
        setRoomReplays(next.replays);
        setAnalytics(next.roomAnalytics);
      } catch (error) {
        setRoomDetail({
          ok: false,
          message: messageFromUnknown(error, 'Room detail could not be loaded.'),
        });
        setRoomReplays({ ok: false, message: messageFromUnknown(error, 'Room replay data could not be loaded.') });
      } finally {
        setRoomLoading(false);
      }
    },
    [authorizedRequest],
  );

  async function runReplayAction(replayId: string, action: 'process' | 'archive') {
    if (!selectedRoomId) {
      setActionError('Select a room before running a replay action.');
      return;
    }

    setBusyReplay(`${action}:${replayId}`);
    setActionError(undefined);
    setNotice(undefined);

    try {
      const updated = await authorizedRequest((token) =>
        action === 'process'
          ? processRoomReplay(token, selectedRoomId, replayId)
          : archiveRoomReplay(token, selectedRoomId, replayId),
      );

      if (!updated?.id) {
        throw new Error('Replay action response did not include a replay.');
      }

      setRoomReplays((current) => {
        if (!current?.ok) {
          return current;
        }

        const exists = current.data.some((replay) => replay.id === updated.id);
        return {
          ok: true,
          data: exists
            ? current.data.map((replay) => (replay.id === updated.id ? updated : replay))
            : [updated, ...current.data],
        };
      });
      setConfirmArchiveReplayId(undefined);
      setNotice(`Replay ${updated.id} is now ${updated.status}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Replay action failed.'));
    } finally {
      setBusyReplay(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Platform & Security Operations"
      title="Live Rooms & Replays"
      description="Monitor live rooms by district, inspect engagement analytics, and process or archive room replays."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      <AdminPanel title="District scope filter">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 340px) auto', gap: 12, alignItems: 'end' }}>
          <AdminField label="District">
            <input
              value={district}
              onChange={(event) => setDistrict(event.target.value)}
              placeholder="Leave blank for all districts (e.g. vively, medsphere)"
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton variant="primary" disabled={loading} onClick={() => void load()}>
            Apply filter
          </AdminButton>
        </div>
      </AdminPanel>

      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminTabs<RoomsTab>
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'directory',
            label: 'Room Directory & Replay Ops',
            count: directory?.ok ? directory.data.length : undefined,
          },
          {
            id: 'active_rooms',
            label: 'Active Live Rooms',
            count: activeRooms?.ok ? activeRooms.data.length : undefined,
          },
          {
            id: 'active_replays',
            label: 'Active Replays',
            count: activeReplays?.ok ? activeReplays.data.length : undefined,
          },
        ]}
      />

      {tab === 'directory' ? (
        <div className="ln-split">
          <AdminPanel
            title="Room directory"
            meta={directory?.ok ? returnedLabel(directory.data.length, 'rooms') : 'GET /rooms'}
          >
            {loading && !directory ? <AdminState title="Loading rooms" detail="Reading the rooms API." /> : null}
            {directory && directory.ok === false ? <AdminAlert tone="error" message={directory.message} /> : null}
            {directory?.ok && directory.data.length === 0 ? (
              <AdminState title="No rooms returned" detail="The rooms list endpoint returned an empty list." />
            ) : null}
            {directory?.ok ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {directory.data.map((room) => {
                  const isSelected = selectedRoomId === room.id;
                  return (
                    <div
                      key={room.id}
                      className="ln-nested-card"
                      style={{
                        borderColor: isSelected ? 'var(--ln-accent)' : undefined,
                        background: isSelected ? 'var(--ln-accent-soft)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13.5, color: 'var(--ln-ink)' }}>{textOrMissing(room.title)}</strong>
                          {room.district ? <StatusBadge status={room.district} /> : null}
                          {room.type ? <StatusBadge status={room.type} /> : null}
                        </div>
                        <AdminButton tone={isSelected ? 'selected' : 'default'} onClick={() => void loadRoom(room.id)}>
                          {isSelected ? 'Inspecting' : 'Open replay ops'}
                        </AdminButton>
                      </div>
                      <AdminFacts
                        items={[
                          { label: 'Room ID', value: <CopyableId value={room.id} /> },
                          { label: 'Host', value: <CopyableId value={room.hostId} /> },
                          {
                            label: 'Participants',
                            value:
                              typeof room.participantCount === 'number'
                                ? String(room.participantCount)
                                : typeof room.presence?.visibleCount === 'number'
                                  ? String(room.presence.visibleCount)
                                  : 'Not provided',
                          },
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}
          </AdminPanel>

          <div className="ln-split-sticky">
            <AdminPanel
              title="Room analytics & replay operations"
              meta={selectedRoomId ? `Room ${selectedRoomId}` : 'Select a room'}
            >
              {!selectedRoomId ? (
                <AdminState title="No room selected" detail="Choose a room from the directory to inspect analytics and manage replays." />
              ) : null}
              {roomLoading ? <AdminState title="Loading room telemetry" detail="Reading room detail, analytics, and replay records." /> : null}
              {roomDetail && roomDetail.ok === false ? <AdminAlert tone="error" message={roomDetail.message} /> : null}
              {roomDetail?.ok ? (
                <div style={{ marginBottom: 14 }}>
                  <AdminFacts
                    items={[
                      { label: 'Room', value: textOrMissing(roomDetail.data.title) },
                      { label: 'Room ID', value: <CopyableId value={roomDetail.data.id} /> },
                      { label: 'District', value: textOrMissing(roomDetail.data.district) },
                      { label: 'Mode', value: textOrMissing(roomDetail.data.mode) },
                      { label: 'Visibility', value: textOrMissing(roomDetail.data.visibility) },
                      { label: 'Host', value: <CopyableId value={roomDetail.data.hostId} /> },
                      { label: 'Created', value: formatWhen(roomDetail.data.createdAt) },
                    ]}
                  />
                </div>
              ) : null}
              {analytics && analytics.ok === false ? <AdminAlert tone="error" message={analytics.message} /> : null}
              {analytics?.ok ? (
                <div style={{ marginBottom: 14 }}>
                  <div className="ln-field-label" style={{ marginBottom: 6 }}>
                    Engagement analytics
                  </div>
                  <AdminFacts
                    items={[
                      { label: 'Peak participants', value: textOrMissing(analytics.data.peakParticipants) },
                      { label: 'Unique participants', value: textOrMissing(analytics.data.uniqueParticipants) },
                      { label: 'Replay views', value: textOrMissing(analytics.data.replayViews) },
                      { label: 'Tracked events', value: textOrMissing(analytics.data.trackedEvents) },
                      { label: 'Avg watch (min)', value: textOrMissing(analytics.data.averageWatchTimeMinutes) },
                    ]}
                  />
                </div>
              ) : null}
              {roomReplays && roomReplays.ok === false ? <AdminAlert tone="error" message={roomReplays.message} /> : null}
              {roomReplays?.ok && roomReplays.data.length === 0 ? (
                <AdminState title="No replays returned" detail="This room currently has no replay recordings." />
              ) : null}
              {roomReplays?.ok && roomReplays.data.length > 0 ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  {roomReplays.data.map((replay) => (
                    <div key={replay.id} className="ln-nested-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        <strong style={{ fontSize: 13.5, color: 'var(--ln-ink)' }}>{textOrMissing(replay.title)}</strong>
                        <StatusBadge status={replay.status} />
                      </div>
                      <AdminFacts
                        items={[
                          { label: 'Replay ID', value: <CopyableId value={replay.id} /> },
                          { label: 'Creator', value: <CopyableId value={replay.creatorId} /> },
                          { label: 'Updated', value: formatWhen(replay.updatedAt) },
                        ]}
                      />
                      <div style={{ marginTop: 10 }}>
                        <AdminToolbar>
                          <AdminButton
                            variant="primary"
                            disabled={Boolean(busyReplay)}
                            onClick={() => void runReplayAction(replay.id, 'process')}
                          >
                            {busyReplay === `process:${replay.id}` ? 'Processing...' : 'Process replay'}
                          </AdminButton>
                          <AdminButton
                            variant="danger"
                            disabled={Boolean(busyReplay)}
                            onClick={() => setConfirmArchiveReplayId(replay.id)}
                          >
                            {busyReplay === `archive:${replay.id}` ? 'Archiving...' : 'Archive replay'}
                          </AdminButton>
                        </AdminToolbar>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </AdminPanel>
          </div>
        </div>
      ) : null}

      {tab === 'active_rooms' ? (
        <EntitySection
          title="Active live rooms"
          meta="GET /analytics/active/rooms"
          loading={loading}
          result={activeRooms}
          emptyTitle="No active rooms returned"
          emptyDetail="The analytics active-rooms endpoint returned an empty list."
        />
      ) : null}

      {tab === 'active_replays' ? (
        <EntitySection
          title="Active replays"
          meta="GET /analytics/active/replays"
          loading={loading}
          result={activeReplays}
          emptyTitle="No active replays returned"
          emptyDetail="The analytics active-replays endpoint returned an empty list."
        />
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmArchiveReplayId)}
        title="Archive room replay?"
        detail={`Replay ${confirmArchiveReplayId ?? ''} will be archived and removed from active playback listings.`}
        confirmLabel="Archive replay"
        destructive
        busy={Boolean(busyReplay)}
        onCancel={() => setConfirmArchiveReplayId(undefined)}
        onConfirm={() => {
          if (confirmArchiveReplayId) {
            void runReplayAction(confirmArchiveReplayId, 'archive');
          }
        }}
      />
    </AdminPage>
  );
}

function EntitySection({
  title,
  meta,
  loading,
  result,
  emptyTitle,
  emptyDetail,
}: {
  title: string;
  meta: string;
  loading: boolean;
  result?: SectionResult<ActiveRoomRecord[]>;
  emptyTitle: string;
  emptyDetail: string;
}) {
  return (
    <AdminPanel title={title} meta={result?.ok ? returnedLabel(result.data.length, 'rows') : meta}>
      {loading && !result ? <AdminState title={`Loading ${title.toLowerCase()}`} detail="Waiting for analytics." /> : null}
      {result && result.ok === false ? <AdminAlert tone="error" message={result.message} /> : null}
      {result?.ok && result.data.length === 0 ? <AdminState title={emptyTitle} detail={emptyDetail} /> : null}
      {result?.ok ? (
        <div style={{ display: 'grid', gap: 10 }}>
          {result.data.map((entity) => (
            <div key={entity.id} className="ln-nested-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5, color: 'var(--ln-ink)' }}>{textOrMissing(entity.title)}</strong>
                  {entity.district ? <StatusBadge status={entity.district} /> : null}
                  {entity.type ? <StatusBadge status={entity.type} /> : null}
                </div>
                <span style={{ fontSize: 12, color: 'var(--ln-muted)' }}>Score: {textOrMissing(entity.score)}</span>
              </div>
              <AdminFacts
                items={[
                  { label: 'ID', value: <CopyableId value={entity.id} /> },
                  { label: 'Creator', value: <CopyableId value={entity.creatorId} /> },
                  { label: 'Last activity', value: formatWhen(entity.lastActivityAt) },
                ]}
              />
              <MetricList metrics={entity.metrics} />
              {entity.rankReasons?.length ? (
                <p style={{ margin: '10px 0 0', color: 'var(--ln-ink-secondary)', fontSize: 13, lineHeight: 1.45 }}>
                  {entity.rankReasons.join(' · ')}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </AdminPanel>
  );
}

function MetricList({ metrics }: { metrics?: Record<string, number> }) {
  const entries = Object.entries(metrics ?? {}).filter(([, value]) => typeof value === 'number' && Number.isFinite(value));

  if (entries.length === 0) {
    return null;
  }

  return (
    <div style={{ marginTop: 10 }}>
      <AdminFacts items={entries.map(([key, value]) => ({ label: key, value: String(value) }))} />
    </div>
  );
}

async function capture<T>(work: () => Promise<T>): Promise<SectionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (isUnauthorized(error)) {
      throw error;
    }

    return { ok: false, message: messageFromUnknown(error, 'Request failed.') };
  }
}

function isUnauthorized(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'status' in error &&
      (error as { status?: number }).status === 401,
  );
}

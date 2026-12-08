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
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminToolbar,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };

export default function RoomsPage() {
  const { authorizedRequest } = useAdminAuth();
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
      setNotice(`Replay ${updated.id} is ${updated.status}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Replay action failed.'));
    } finally {
      setBusyReplay(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Rooms"
      title="Active rooms"
      description="Active rankings come from analytics. Replay actions use the rooms replay endpoints for the selected room. Empty sections mean the API returned no rows."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      <AdminPanel title="District filter">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 320px) auto', gap: 12, alignItems: 'end' }}>
          <AdminField label="District">
            <input
              value={district}
              onChange={(event) => setDistrict(event.target.value)}
              placeholder="Leave blank for the API default scope"
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={loading} onClick={() => void load()}>
            Apply
          </AdminButton>
        </div>
      </AdminPanel>

      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <EntitySection
        title="Active rooms"
        meta="GET /analytics/active/rooms"
        loading={loading}
        result={activeRooms}
        emptyTitle="No active rooms returned"
        emptyDetail="The analytics active-rooms endpoint returned an empty list."
      />
      <EntitySection
        title="Active replays"
        meta="GET /analytics/active/replays"
        loading={loading}
        result={activeReplays}
        emptyTitle="No active replays returned"
        emptyDetail="The analytics active-replays endpoint returned an empty list."
      />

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
            {directory.data.map((room) => (
              <div key={room.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Room', value: textOrMissing(room.title) },
                    { label: 'Id', value: textOrMissing(room.id) },
                    { label: 'District', value: textOrMissing(room.district) },
                    { label: 'Type', value: textOrMissing(room.type) },
                    { label: 'Host', value: textOrMissing(room.hostId) },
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
                <div style={{ marginTop: 10 }}>
                  <AdminButton tone={selectedRoomId === room.id ? 'selected' : 'default'} onClick={() => void loadRoom(room.id)}>
                    {selectedRoomId === room.id ? 'Selected' : 'Open replay ops'}
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </AdminPanel>

      <AdminPanel title="Replay operations" meta={selectedRoomId ? `Room ${selectedRoomId}` : 'Select a room'}>
        {!selectedRoomId ? (
          <AdminState title="No room selected" detail="Choose a room from the directory to load its replays." />
        ) : null}
        {roomLoading ? <AdminState title="Loading room replays" detail="Reading room replay and analytics endpoints." /> : null}
        {roomDetail && roomDetail.ok === false ? <AdminAlert tone="error" message={roomDetail.message} /> : null}
        {roomDetail?.ok ? (
          <AdminFacts
            items={[
              { label: 'Room', value: textOrMissing(roomDetail.data.title) },
              { label: 'Id', value: textOrMissing(roomDetail.data.id) },
              { label: 'District', value: textOrMissing(roomDetail.data.district) },
              { label: 'Type', value: textOrMissing(roomDetail.data.type) },
              { label: 'Mode', value: textOrMissing(roomDetail.data.mode) },
              { label: 'Host', value: textOrMissing(roomDetail.data.hostId) },
              { label: 'Visibility', value: textOrMissing(roomDetail.data.visibility) },
              {
                label: 'Participants',
                value:
                  typeof roomDetail.data.participantCount === 'number'
                    ? String(roomDetail.data.participantCount)
                    : typeof roomDetail.data.presence?.visibleCount === 'number'
                      ? String(roomDetail.data.presence.visibleCount)
                      : 'Not provided',
              },
              { label: 'Created', value: formatWhen(roomDetail.data.createdAt) },
            ]}
          />
        ) : null}
        {analytics && analytics.ok === false ? <AdminAlert tone="error" message={analytics.message} /> : null}
        {analytics?.ok ? (
          <AdminFacts
            items={[
              { label: 'Title', value: textOrMissing(analytics.data.title) },
              { label: 'Peak participants', value: textOrMissing(analytics.data.peakParticipants) },
              { label: 'Unique participants', value: textOrMissing(analytics.data.uniqueParticipants) },
              { label: 'Replay views', value: textOrMissing(analytics.data.replayViews) },
              { label: 'Tracked events', value: textOrMissing(analytics.data.trackedEvents) },
              { label: 'Average watch minutes', value: textOrMissing(analytics.data.averageWatchTimeMinutes) },
            ]}
          />
        ) : null}
        {roomReplays && roomReplays.ok === false ? <AdminAlert tone="error" message={roomReplays.message} /> : null}
        {roomReplays?.ok && roomReplays.data.length === 0 ? (
          <AdminState title="No replays returned" detail="This room's replay endpoint returned an empty list." />
        ) : null}
        {roomReplays?.ok
          ? roomReplays.data.map((replay) => (
              <div key={replay.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Replay', value: textOrMissing(replay.title) },
                    { label: 'Id', value: textOrMissing(replay.id) },
                    { label: 'Status', value: textOrMissing(replay.status) },
                    { label: 'Room', value: textOrMissing(replay.roomId) },
                    { label: 'Creator', value: textOrMissing(replay.creatorId) },
                    { label: 'Updated', value: formatWhen(replay.updatedAt) },
                  ]}
                />
                <AdminToolbar>
                  <AdminButton
                    disabled={Boolean(busyReplay)}
                    onClick={() => void runReplayAction(replay.id, 'process')}
                  >
                    {busyReplay === `process:${replay.id}` ? 'Processing...' : 'Process'}
                  </AdminButton>
                  <AdminButton
                    disabled={Boolean(busyReplay)}
                    onClick={() => void runReplayAction(replay.id, 'archive')}
                  >
                    {busyReplay === `archive:${replay.id}` ? 'Archiving...' : 'Archive'}
                  </AdminButton>
                </AdminToolbar>
              </div>
            ))
          : null}
      </AdminPanel>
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
      {result?.ok
        ? result.data.map((entity) => (
            <div key={entity.id} style={nestedCardStyle}>
              <AdminFacts
                items={[
                  { label: 'Title', value: textOrMissing(entity.title) },
                  { label: 'Id', value: textOrMissing(entity.id) },
                  { label: 'Type', value: textOrMissing(entity.type) },
                  { label: 'District', value: textOrMissing(entity.district) },
                  { label: 'Creator', value: textOrMissing(entity.creatorId) },
                  { label: 'Score', value: textOrMissing(entity.score) },
                  { label: 'Last activity', value: formatWhen(entity.lastActivityAt) },
                ]}
              />
              <MetricList metrics={entity.metrics} />
              {entity.rankReasons?.length ? (
                <p style={{ margin: '10px 0 0', color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>
                  {entity.rankReasons.join(' · ')}
                </p>
              ) : null}
            </div>
          ))
        : null}
    </AdminPanel>
  );
}

function MetricList({ metrics }: { metrics?: Record<string, number> }) {
  const entries = Object.entries(metrics ?? {}).filter(([, value]) => typeof value === 'number' && Number.isFinite(value));

  if (entries.length === 0) {
    return <p style={{ margin: '10px 0 0', color: '#647067', fontSize: 13 }}>No metrics were returned.</p>;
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

const nestedCardStyle = {
  marginTop: 12,
  padding: 12,
  border: '1px solid #E1E5DD',
  borderRadius: 8,
  background: '#FBFCFA',
};

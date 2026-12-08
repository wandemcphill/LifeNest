import { requireAdminApiList } from '../../lib/admin-api';
import type { ActiveEntityDto, ReplayDto, RoomAnalyticsDto, RoomDto } from '../../types/admin-api';
import { callAdminApi } from '../auth/admin-api-session';

export type LiveRoomRecord = RoomDto;
export type ActiveRoomRecord = ActiveEntityDto;
export type RoomReplayRecord = ReplayDto;

export function listActiveRooms(token: string, district?: string) {
  return callAdminApi(token, async (api) => {
    const rooms = await api.rooms.listActiveRooms(district ? { district } : {});
    return requireAdminApiList<ActiveEntityDto>(rooms, 'Active room list');
  });
}

export function listActiveReplays(token: string, district?: string) {
  return callAdminApi(token, async (api) => {
    const replays = await api.rooms.listActiveReplays(district ? { district } : {});
    return requireAdminApiList<ActiveEntityDto>(replays, 'Active replay list');
  });
}

export function listDirectoryRooms(token: string) {
  return callAdminApi(token, async (api) => {
    const rooms = await api.rooms.listRooms();
    return requireAdminApiList<RoomDto>(rooms, 'Room list');
  });
}

export function fetchRoomAnalytics(token: string, roomId: string) {
  return callAdminApi(token, (api) => api.rooms.roomAnalytics(roomId));
}

export function fetchRoomDetail(token: string, roomId: string) {
  return callAdminApi(token, async (api) => {
    const room = await api.rooms.getRoom(roomId);
    if (!room?.id) {
      throw new Error('Room detail response did not include a room id.');
    }
    return room;
  });
}

export function listVisibleReplays(token: string, roomId?: string) {
  return callAdminApi(token, async (api) => {
    const replays = await api.rooms.listReplays(roomId ? { roomId } : {});
    return requireAdminApiList<ReplayDto>(replays, 'Replay list');
  });
}

export function listRoomReplays(token: string, roomId: string) {
  return callAdminApi(token, async (api) => {
    const replays = await api.rooms.listRoomReplays(roomId);
    return requireAdminApiList<ReplayDto>(replays, 'Room replay list');
  });
}

export function processRoomReplay(token: string, roomId: string, replayId: string) {
  return callAdminApi(token, (api) => api.rooms.processRoomReplay(roomId, replayId));
}

export function archiveRoomReplay(token: string, roomId: string, replayId: string) {
  return callAdminApi(token, (api) => api.rooms.archiveRoomReplay(roomId, replayId));
}

export type RoomAnalyticsRecord = RoomAnalyticsDto;

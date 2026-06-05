import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  CurrentUser,
  type RequestUser,
} from '../../../common/auth/current-user.decorator';
import { ReplayService } from '../../replays/replay.service';
import { RoomService } from '../room.service';

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly rooms: RoomService,
    private readonly replays: ReplayService,
  ) {}

  @Get()
  getRooms(@CurrentUser() currentUser?: RequestUser) {
    return this.rooms.listRooms({ currentUser });
  }

  @Post()
  createRoom(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.rooms.createRoom({
      ...body,
      currentUser,
      actorId: currentUser?.id || body?.actorId,
      actorRole: currentUser?.role || body?.actorRole,
    });
  }

  @Post(':id/join')
  joinRoom(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.joinRoom(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/leave')
  leaveRoom(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.leaveRoom(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/participants/leave')
  leaveRoomParticipant(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.leaveRoom(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/threads')
  createThreadMessage(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.createThreadMessage(
      id,
      this.withCurrentUser(body, currentUser),
    );
  }

  @Post(':id/consents')
  recordRoomConsent(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.recordRoomConsent(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/lifecycle')
  transitionRoomLifecycle(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.transitionRoomLifecycle(
      id,
      this.withCurrentUser(body, currentUser),
    );
  }

  @Post(':id/reports')
  reportRoomLineage(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.reportRoomLineage(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/media-token')
  createRoomMediaToken(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.createRoomMediaToken(
      id,
      this.withCurrentUser(body, currentUser),
    );
  }

  @Get(':id/reports')
  listRoomReports(
    @Param('id') id: string,
    @Query() query: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.listRoomReports(
      id,
      this.withCurrentUser(query, currentUser),
    );
  }

  @Post(':id/raise-hand')
  raiseHand(@Param('id') id: string, @Body() body: any) {
    return this.rooms.raiseHand(id, body);
  }

  @Post(':id/audio-requests')
  requestAudio(@Param('id') id: string, @Body() body: any) {
    return this.rooms.requestAudio(id, body);
  }

  @Post(':id/stage-requests')
  requestStage(@Param('id') id: string, @Body() body: any) {
    return this.rooms.requestStage(id, body);
  }

  @Post(':id/stage-requests/:requestId/review')
  reviewStageRequest(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: any,
  ) {
    return this.rooms.reviewStageRequest(id, requestId, body);
  }

  @Post(':id/requests/:requestId/cancel')
  cancelRequest(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: any,
  ) {
    return this.rooms.cancelRequest(id, requestId, body);
  }

  @Post(':id/stage-requests/:requestId/cancel')
  cancelStageRequest(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: any,
  ) {
    return this.rooms.cancelRequest(id, requestId, body);
  }

  @Post(':id/audio-requests/:requestId/cancel')
  cancelAudioRequest(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: any,
  ) {
    return this.rooms.cancelRequest(id, requestId, body);
  }

  @Post(':id/requests/expire')
  expireRequests(@Param('id') id: string, @Body() body: any) {
    return this.rooms.expireRequests(id, body);
  }

  @Post(':id/stage-requests/expire')
  expireStageRequests(@Param('id') id: string, @Body() body: any) {
    return this.rooms.expireRequests(id, body);
  }

  @Post(':id/audio-requests/expire')
  expireAudioRequests(@Param('id') id: string, @Body() body: any) {
    return this.rooms.expireRequests(id, body);
  }

  @Post(':id/reactions/burst')
  createReactionBurst(@Param('id') id: string, @Body() body: any) {
    return this.rooms.createReactionBurst(id, body);
  }

  @Post(':id/recordings/start')
  startRecording(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.startRecording(id, this.withCurrentUser(body, currentUser));
  }

  @Post(':id/recordings/stop')
  stopRecording(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.rooms.stopRecording(id, this.withCurrentUser(body, currentUser));
  }

  @Get(':id/replays')
  getRoomReplays(@Param('id') id: string) {
    return this.replays.listReplays(id);
  }

  @Post(':id/replays')
  saveRoomReplay(@Param('id') id: string, @Body() body: any) {
    return this.replays.saveReplay({
      ...body,
      roomId: id,
    });
  }

  @Post(':id/replays/:replayId/process')
  processRoomReplay(
    @Param('id') id: string,
    @Param('replayId') replayId: string,
  ) {
    return this.replays.processReplay(replayId, id);
  }

  @Post(':id/replays/:replayId/archive')
  archiveRoomReplay(
    @Param('id') id: string,
    @Param('replayId') replayId: string,
  ) {
    return this.replays.archiveReplay(replayId, id);
  }

  @Get(':id')
  getRoom(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.rooms.getRoom(id, { currentUser });
  }

  private withCurrentUser(body: any = {}, currentUser?: RequestUser) {
    return {
      ...body,
      currentUser,
      actorId: currentUser?.id || body?.actorId,
      actorRole: currentUser?.role || body?.actorRole,
      userId: currentUser?.id || body?.userId,
    };
  }
}

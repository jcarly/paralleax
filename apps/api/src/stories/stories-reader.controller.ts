import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import {
  CreateReaderSaveDto,
  PaginationQueryDto,
  SaveReaderProgressDto,
  SetStoryCollaboratorDto,
  StoryRuntimeSliceDto,
  UpdateReaderSaveDto,
  UpdateStoryAccessDto,
} from './dto/stories.dto';
import { StoriesService } from './stories.service';
import { CurrentUser, OptionalAuth, type RequestUser } from '../auth/auth.decorators';
import { STORY_MUTATION_RATE_LIMIT, STORY_READ_RATE_LIMIT } from './story-controller.constants';
import { Throttle } from '@nestjs/throttler';

@Throttle({ default: { limit: STORY_MUTATION_RATE_LIMIT, ttl: 60_000 } })
@Controller('stories')
export class StoriesReaderController {
  constructor(private readonly stories: StoriesService) {}

  @Post(':storyId/runtime/slice')
  @HttpCode(200)
  @OptionalAuth()
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  getRuntimeSlice(
    @Param('storyId') id: string,
    @Body() input: StoryRuntimeSliceDto,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.stories.getRuntimeSlice(id, user?.id, input);
  }

  @Get(':storyId/runtime/context')
  @OptionalAuth()
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  getRuntimeContextPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.stories.getRuntimeContextPage(id, user?.id, query.page, query.pageSize);
  }

  @Get(':storyId/runtime')
  @OptionalAuth()
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  getRuntimeBootstrap(@Param('storyId') id: string, @CurrentUser() user?: RequestUser) {
    return this.stories.getRuntimeBootstrap(id, user?.id);
  }

  @Get(':storyId/editor')
  getEditorBootstrap(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.getEditorBootstrap(id, user.id);
  }

  @Get(':storyId/editor/context')
  getEditorContextPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getEditorContextPage(id, user.id, query.page, query.pageSize);
  }

  @Get(':storyId/editor/interactions')
  getEditorInteractionPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getEditorInteractionPage(id, user.id, query.page, query.pageSize);
  }

  @Get(':storyId/editor/triggers')
  getEditorTriggerPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getEditorTriggerPage(id, user.id, query.page, query.pageSize);
  }

  @Get(':storyId/editor/content/interactions')
  getEditorInteractionContentPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getEditorInteractionContentPage(id, user.id, query.page, query.pageSize);
  }

  @Get(':storyId/editor/content/triggers')
  getEditorTriggerContentPage(
    @Param('storyId') id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getEditorTriggerContentPage(id, user.id, query.page, query.pageSize);
  }

  @Sse(':storyId/events')
  @Header('X-Accel-Buffering', 'no')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  stream(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.stream(id, user.id);
  }

  @Get(':storyId/history')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  getHistory(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.getHistory(id, user.id);
  }

  @Post(':storyId/history/undo')
  undo(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.undo(id, user.id);
  }

  @Post(':storyId/history/redo')
  redo(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.redo(id, user.id);
  }

  @Get(':storyId/access')
  getAccess(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.getAccess(id, user.id);
  }

  @Patch(':storyId/access')
  updateAccess(
    @Param('storyId') id: string,
    @Body() input: UpdateStoryAccessDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateAccess(id, input, user.id);
  }

  @Post(':storyId/access/collaborators')
  setCollaborator(
    @Param('storyId') id: string,
    @Body() input: SetStoryCollaboratorDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.setCollaborator(id, input, user.id);
  }

  @Delete(':storyId/access/collaborators/:userId')
  @HttpCode(204)
  removeCollaborator(
    @Param('storyId') id: string,
    @Param('userId') collaboratorId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.removeCollaborator(id, collaboratorId, user.id);
  }

  @Get(':storyId/progress')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  async getProgress(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return { progress: await this.stories.getProgress(id, user.id) };
  }

  @Patch(':storyId/progress')
  saveProgress(
    @Param('storyId') id: string,
    @Body() input: SaveReaderProgressDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.saveProgress(id, input, user.id);
  }

  @Delete(':storyId/progress')
  @HttpCode(204)
  deleteProgress(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.deleteProgress(id, user.id);
  }

  @Get(':storyId/progress/simulation')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  async getSimulationProgress(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return { progress: await this.stories.getProgress(id, user.id, 'simulation') };
  }

  @Patch(':storyId/progress/simulation')
  saveSimulationProgress(
    @Param('storyId') id: string,
    @Body() input: SaveReaderProgressDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.saveProgress(id, input, user.id, 'simulation');
  }

  @Delete(':storyId/progress/simulation')
  @HttpCode(204)
  deleteSimulationProgress(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.deleteProgress(id, user.id, 'simulation');
  }

  @Get(':storyId/progress/saves')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  listReaderSaves(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.listReaderSaves(id, user.id);
  }

  @Post(':storyId/progress/saves')
  createReaderSave(
    @Param('storyId') id: string,
    @Body() input: CreateReaderSaveDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createReaderSave(id, input, user.id);
  }

  @Get(':storyId/progress/saves/:saveId')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  getReaderSave(
    @Param('storyId') id: string,
    @Param('saveId') saveId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.getReaderSave(id, saveId, user.id);
  }

  @Patch(':storyId/progress/saves/:saveId')
  updateReaderSave(
    @Param('storyId') id: string,
    @Param('saveId') saveId: string,
    @Body() input: UpdateReaderSaveDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateReaderSave(id, saveId, input, user.id);
  }

  @Delete(':storyId/progress/saves/:saveId')
  @HttpCode(204)
  deleteReaderSave(
    @Param('storyId') id: string,
    @Param('saveId') saveId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteReaderSave(id, saveId, user.id);
  }
}

import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  Sse,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  CreateStoryDto,
  ImportChoiceScriptDto,
  ImportQspDto,
  QspImportQueryDto,
  StoryListQueryDto,
} from './dto/stories.dto';
import { StoriesService } from './stories.service';
import { StoryImportService } from './application/story-import';
import { NativeStoryImportService } from './application/native-story-import';
import { QspImportProgressService } from './application/qsp-import-progress.service';
import { CurrentUser, OptionalAuth, Public, type RequestUser } from '../auth/auth.decorators';
import {
  nativeStoryFilename,
  nativeStoryResponse,
  readNativeStoryFile,
  responseAbortSignal,
} from './story-controller.helpers';
import { STORY_MUTATION_RATE_LIMIT, STORY_READ_RATE_LIMIT } from './story-controller.constants';
import { Throttle } from '@nestjs/throttler';
import { readBinaryRequestBody } from '../operations/request-body';

@Throttle({ default: { limit: STORY_MUTATION_RATE_LIMIT, ttl: 60_000 } })
@Controller('stories')
export class StoriesLibraryController {
  constructor(
    private readonly stories: StoriesService,
    private readonly storyImports: StoryImportService,
    private readonly qspProgress: QspImportProgressService,
    private readonly nativeStories: NativeStoryImportService,
  ) {}

  @Get()
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  list(@Query() query: StoryListQueryDto, @CurrentUser() user: RequestUser) {
    return this.stories.list(user.id, query);
  }

  @Public()
  @Get('public')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  listPublic(@Query() query: StoryListQueryDto) {
    return this.stories.listPublic({ ...query, filter: 'all' });
  }

  @Post() create(@Body() input: CreateStoryDto, @CurrentUser() user: RequestUser) {
    return this.stories.create(input, user.id);
  }

  @Post('demo')
  createDemo(@CurrentUser() user: RequestUser) {
    return this.stories.createDemo(user.id, user.role);
  }

  @Post('imports/choicescript')
  @Header('Cache-Control', 'private, no-store')
  importChoiceScript(
    @Body() input: ImportChoiceScriptDto,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.storyImports.createChoiceScript(
      input,
      user.id,
      input.confirmWarnings,
      responseAbortSignal(response),
    );
  }

  @Post('imports/native/preview')
  @HttpCode(200)
  async previewNative(@Req() request: Request) {
    const bytes = await readNativeStoryFile(request);
    return nativeStoryResponse(() => this.nativeStories.preview(bytes));
  }

  @Post('imports/native')
  async importNative(@Req() request: Request, @CurrentUser() user: RequestUser) {
    const bytes = await readNativeStoryFile(request);
    return nativeStoryResponse(() => this.nativeStories.create(bytes, user.id));
  }

  @Post('imports/qsp')
  @Header('Cache-Control', 'private, no-store')
  importQsp(
    @Body() input: ImportQspDto,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.storyImports.createQsp(
      input,
      user.id,
      input.confirmWarnings,
      responseAbortSignal(response),
    );
  }

  @Sse('imports/qsp/progress/:progressId')
  @Header('X-Accel-Buffering', 'no')
  streamQspImportProgress(
    @Param('progressId', new ParseUUIDPipe({ version: '4' })) progressId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.qspProgress.stream(user.id, progressId);
  }

  @Post('imports/qsp/admin')
  @Header('Cache-Control', 'private, no-store')
  async importUnlimitedQsp(
    @Query() input: QspImportQueryDto,
    @Req() request: Request,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (user.role !== 'admin') {
      throw new ForbiddenException('Administrator access required');
    }
    const contentType = request.get('content-type');
    if (contentType?.toLocaleLowerCase().startsWith('application/octet-stream') !== true) {
      throw new UnsupportedMediaTypeException('Expected an application/octet-stream QSP file');
    }
    return this.storyImports.createUnlimitedQsp({
      input: { name: input.name, format: input.format },
      bytes: await readBinaryRequestBody(request),
      userId: user.id,
      confirmWarnings: input.confirmWarnings,
      progressId: input.progressId,
      abortSignal: responseAbortSignal(response),
    });
  }

  @Get(':storyId/export')
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  async exportNative(
    @Param('storyId') id: string,
    @CurrentUser() user: RequestUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.stories.exportNative(id, user.id);
    response.attachment(nativeStoryFilename(file.story.title));
    return file;
  }

  @Get(':storyId')
  @OptionalAuth()
  @Throttle({ default: { limit: STORY_READ_RATE_LIMIT, ttl: 60_000 } })
  get(@Param('storyId') id: string, @CurrentUser() user?: RequestUser) {
    return this.stories.get(id, user?.id);
  }
}

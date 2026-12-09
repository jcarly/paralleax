import { Type } from 'class-transformer';
import {
  MAX_GRAPH_DECORATION_TEXT_LENGTH,
  MAX_GRAPH_TEXT_SIZE,
  MAX_INTERACTION_BODY_LENGTH,
  MAX_READER_SAVE_NAME_LENGTH,
  MAX_STORY_PAGE_SIZE,
  STORY_EDITOR_PAGE_SIZE,
  STORY_LIST_PAGE_SIZE,
  MIN_GRAPH_FRAME_HEIGHT,
  MIN_GRAPH_FRAME_WIDTH,
  MIN_GRAPH_TEXT_SIZE,
  type StoryCommentPolicy,
  type StoryCollaboratorRole,
  type StoryEditPolicy,
  type StoryVisibility,
} from '@paralleax/shared';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsIn,
  IsInt,
  IsISO8601,
  IsString,
  Matches,
  Min,
  Max,
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PositionDto } from './position.dto';
import { ConditionalTextBlockDto, ItemEffectDto, StatEffectDto } from './story-trigger.dto';

export { PositionDto } from './position.dto';
export {
  ChoiceScriptSourceFileDto,
  ImportChoiceScriptDto,
  QspSourceMetadataDto,
  QspImportQueryDto,
  QspSourceFileDto,
  ImportQspDto,
} from './story-import.dto';
export {
  CreateLocationDto,
  UpdateLocationDto,
  CreateCharacterDto,
  UpdateCharacterDto,
  CreateCharacterStatDto,
  UpdateCharacterStatDto,
  CreateStatDefinitionDto,
  UpdateStatDefinitionDto,
  CreateStatAssignmentDto,
  UpdateStatAssignmentDto,
  CreateItemDefinitionDto,
  UpdateItemDefinitionDto,
  ItemDefinitionStatDto,
  CreateCharacterItemDto,
  MoveItemInstanceDto,
} from './story-context.dto';
export {
  StatEffectDto,
  ItemEffectDto,
  DateRangeDto,
  TimeSlotDto,
  TemporalSpecDto,
  TriggerConditionDto,
  ConditionalTextBlockDto,
  TriggerConditionGroupDto,
  CreateTriggerDto,
  UpdateTriggerDto,
} from './story-trigger.dto';

export class StoryGraphInteractionPositionUpdateDto {
  @IsString() @IsNotEmpty() interactionId!: string;
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position!: PositionDto;
}

export class StoryGraphTriggerPositionUpdateDto {
  @IsString() @IsNotEmpty() interactionId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  triggerIds!: string[];
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position!: PositionDto;
}

export class UpdateStoryGraphPositionsDto {
  @IsArray()
  @ArrayMaxSize(5_000)
  @ValidateNested({ each: true })
  @Type(() => StoryGraphInteractionPositionUpdateDto)
  interactionUpdates!: StoryGraphInteractionPositionUpdateDto[];
  @IsArray()
  @ArrayMaxSize(5_000)
  @ValidateNested({ each: true })
  @Type(() => StoryGraphTriggerPositionUpdateDto)
  triggerUpdates!: StoryGraphTriggerPositionUpdateDto[];
}

export class CreateStoryDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
}

export class PaginationQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_STORY_PAGE_SIZE)
  pageSize = STORY_EDITOR_PAGE_SIZE;
}

export class StoryListQueryDto extends PaginationQueryDto {
  override pageSize = STORY_LIST_PAGE_SIZE;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  query?: string;

  @IsOptional()
  @IsIn(['all', 'editable', 'commentable', 'owned'])
  filter: 'all' | 'editable' | 'commentable' | 'owned' = 'all';

  @IsOptional()
  @IsIn(['updated', 'title'])
  sort: 'updated' | 'title' = 'updated';
}

export class StoryRuntimeSliceDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  currentInteractionId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STORY_PAGE_SIZE)
  @IsString({ each: true })
  interactionIds?: string[];

  @IsOptional()
  @IsBoolean()
  includeOptions?: boolean;
}

export class UpdateStoryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/)
  startDateTime?: string;
}

export class UpdateStoryAccessDto {
  @IsIn(['private', 'authenticated', 'public', 'unlisted', 'invitation'])
  visibility!: StoryVisibility;
  @IsIn(['owner', 'collaborators', 'authenticated'])
  editPolicy!: StoryEditPolicy;
  @IsIn(['editors', 'readers'])
  commentPolicy!: StoryCommentPolicy;
}

export class SetStoryCollaboratorDto {
  @IsEmail() @MaxLength(320) email!: string;
  @IsIn(['viewer', 'editor']) role!: StoryCollaboratorRole;
}

export class SaveReaderProgressDto {
  @IsArray()
  @ArrayMaxSize(10_000)
  @IsString({ each: true })
  journeyInteractionIds!: string[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5_000)
  @IsString({ each: true })
  ownedItemIds?: string[];
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  randomSeed?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(10_001)
  @IsISO8601({}, { each: true })
  stepStartedAt?: string[];
}

export class CreateReaderSaveDto extends SaveReaderProgressDto {
  @IsString() @IsNotEmpty() @MaxLength(MAX_READER_SAVE_NAME_LENGTH) name!: string;
}

export class UpdateReaderSaveDto extends CreateReaderSaveDto {}

export class CreateInteractionDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() parentId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;
}

export class CreateGroupDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  interactionIds!: string[];
  @IsOptional() @IsString() @IsNotEmpty() parentGroupId?: string;
}

export class UpdateGroupDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  interactionIds?: string[];
  @IsOptional() @IsString() @IsNotEmpty() parentGroupId?: string | null;
  @IsOptional() @IsString() @IsNotEmpty() beforeGroupId?: string | null;
}

abstract class GraphDecorationStyleFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(MIN_GRAPH_FRAME_WIDTH)
  width?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  @Min(MIN_GRAPH_FRAME_HEIGHT)
  height?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(MAX_GRAPH_DECORATION_TEXT_LENGTH)
  text?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(MIN_GRAPH_TEXT_SIZE)
  @Max(MAX_GRAPH_TEXT_SIZE)
  fontSize?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['sans', 'serif', 'monospace', 'display'])
  fontFamily?: 'sans' | 'serif' | 'monospace' | 'display';
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['normal', 'bold'])
  fontWeight?: 'normal' | 'bold';
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['normal', 'italic'])
  fontStyle?: 'normal' | 'italic';
}

export class CreateGraphDecorationDto extends GraphDecorationStyleFieldsDto {
  @IsIn(['frame', 'text']) kind!: 'frame' | 'text';
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position!: PositionDto;
}

export class UpdateGraphDecorationDto extends GraphDecorationStyleFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;
}

export class UpdateInteractionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  title?: string;
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(MAX_INTERACTION_BODY_LENGTH)
  body?: string | null;
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  locationId?: string | null;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  characterIds?: string[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => StatEffectDto)
  statEffects?: StatEffectDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ItemEffectDto)
  itemEffects?: ItemEffectDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ConditionalTextBlockDto)
  conditionalTextBlocks?: ConditionalTextBlockDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  durationMinutes?: number;
}

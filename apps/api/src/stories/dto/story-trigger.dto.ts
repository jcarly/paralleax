import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsNotEmpty,
  IsObject,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Min,
  Max,
  ArrayMaxSize,
  ArrayMinSize,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PositionDto } from './position.dto';

export class StatEffectDto {
  @IsString() statId!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  itemId?: string;
  @IsIn(['add', 'set']) operation!: 'add' | 'set';
  @ValidateIf((effect: StatEffectDto) => effect.expression === undefined)
  @IsDefined()
  value?: unknown;
  @ValidateIf(
    (effect: StatEffectDto, value: unknown) => effect.value === undefined && value !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  expression?: string;
}

export class ItemEffectDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  itemId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  itemDefinitionId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  characterId?: string;
  @IsIn(['obtain', 'lose']) operation!: 'obtain' | 'lose';
}

export class DateRangeDto {
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
}

export class TimeSlotDto {
  @IsString() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) startTime!: string;
  @IsString() @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/) endTime!: string;
}

export class TemporalSpecDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(366)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true })
  dates?: string[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => DateRangeDto)
  dateRanges?: DateRangeDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(7)
  @IsIn(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], {
    each: true,
  })
  weekdays?: Array<
    'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'
  >;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(48)
  @ValidateNested({ each: true })
  @Type(() => TimeSlotDto)
  timeSlots?: TimeSlotDto[];
}

export class TriggerConditionDto {
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsString()
  interactionId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsBoolean()
  hasBeenVisited?: boolean;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsString()
  locationId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsBoolean()
  isCurrentLocation?: boolean;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsString()
  characterId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsBoolean()
  isPresent?: boolean;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsString()
  statId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto, value: unknown) =>
      condition.statId !== undefined && value !== undefined,
  )
  @IsString()
  itemId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto, value: unknown) =>
      condition.statId !== undefined && value !== undefined,
  )
  @IsString()
  comparisonStatId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto, value: unknown) =>
      condition.comparisonStatId !== undefined && value !== undefined,
  )
  @IsString()
  comparisonItemId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto, value: unknown) =>
      condition.statId !== undefined &&
      condition.value === undefined &&
      condition.comparisonStatId === undefined &&
      value !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  expression?: string;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.itemDefinitionId === undefined &&
      condition.temporal === undefined,
  )
  @IsIn(['eq', 'neq', 'lt', 'lte', 'gt', 'gte'])
  operator?: 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte';
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.statId !== undefined &&
      condition.comparisonStatId === undefined &&
      condition.expression === undefined,
  )
  @IsDefined()
  value?: unknown;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.temporal === undefined,
  )
  @IsString()
  itemDefinitionId?: string;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.temporal === undefined,
  )
  @IsBoolean()
  isOwned?: boolean;
  @ValidateIf(
    (condition: TriggerConditionDto) =>
      condition.interactionId === undefined &&
      condition.locationId === undefined &&
      condition.characterId === undefined &&
      condition.statId === undefined &&
      condition.itemDefinitionId === undefined,
  )
  @IsObject()
  @ValidateNested()
  @Type(() => TemporalSpecDto)
  temporal?: TemporalSpecDto;
}

export class ConditionalTextBlockDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  id!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TriggerConditionDto)
  conditions!: TriggerConditionDto[];
}

export class TriggerConditionGroupDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  id!: string;

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TriggerConditionDto)
  conditions!: TriggerConditionDto[];
}

abstract class TriggerPropertiesDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  inputInteractionIds?: string[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TriggerConditionDto)
  conditions?: TriggerConditionDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TriggerConditionGroupDto)
  conditionGroups?: TriggerConditionGroupDto[];
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  appearanceProbability?: number;
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  timerSeconds?: number | null;
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position?: PositionDto;
}

export class CreateTriggerDto extends TriggerPropertiesDto {}

export class UpdateTriggerDto extends TriggerPropertiesDto {}

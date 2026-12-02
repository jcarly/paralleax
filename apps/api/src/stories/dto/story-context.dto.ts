import { Type } from 'class-transformer';
import { ITEM_RELATIONSHIP_TYPES, type ItemRelationshipType } from '@paralleax/shared';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsNotEmpty,
  IsNumber,
  IsIn,
  IsString,
  ArrayMaxSize,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

abstract class DescriptiveAssetFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  description?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  category?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;
}

export class CreateLocationDto extends DescriptiveAssetFieldsDto {
  @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
}

export class UpdateLocationDto extends DescriptiveAssetFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;
}

export class CreateCharacterDto extends DescriptiveAssetFieldsDto {
  @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isPlayable?: boolean;
}

export class UpdateCharacterDto extends DescriptiveAssetFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isPlayable?: boolean;
}

export class CreateCharacterStatDto {
  @IsString() @IsNotEmpty() statDefinitionId!: string;
  @IsDefined() initialValue!: unknown;
}

export class UpdateCharacterStatDto {
  @IsDefined() initialValue!: unknown;
}

export class CreateStatDefinitionDto {
  @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['number', 'boolean', 'string'])
  valueType?: 'number' | 'boolean' | 'string';
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  category?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  changePerHour?: number;
}

export class UpdateStatDefinitionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  category?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2048)
  imageUrl?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber()
  changePerHour?: number;
}

export class CreateStatAssignmentDto {
  @IsString() @IsNotEmpty() statDefinitionId!: string;
  @IsIn(['story', 'character', 'location', 'itemDefinition'])
  ownerType!: 'story' | 'character' | 'location' | 'itemDefinition';
  @ValidateIf((input: CreateStatAssignmentDto) => input.ownerType !== 'story')
  @IsString()
  @IsNotEmpty()
  ownerId?: string;
  @IsDefined() initialValue!: unknown;
}

export class UpdateStatAssignmentDto {
  @IsDefined() initialValue!: unknown;
}

export class CreateItemDefinitionDto extends DescriptiveAssetFieldsDto {
  @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ItemDefinitionStatDto)
  stats?: ItemDefinitionStatDto[];
}

export class UpdateItemDefinitionDto extends DescriptiveAssetFieldsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ItemDefinitionStatDto)
  stats?: ItemDefinitionStatDto[];
}

export class ItemDefinitionStatDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  id?: string;
  @IsString() @IsNotEmpty() statDefinitionId!: string;
  @IsDefined() initialValue!: unknown;
}

export class CreateCharacterItemDto {
  @IsString() @IsNotEmpty() itemDefinitionId!: string;
}

export class MoveItemInstanceDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  characterId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  locationId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  parentItemId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(ITEM_RELATIONSHIP_TYPES)
  relationshipType?: ItemRelationshipType;
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  slotKey?: string;
}

import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBase64,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsIn,
  IsString,
  IsUUID,
  Matches,
  ArrayMaxSize,
  ArrayMinSize,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ChoiceScriptSourceFileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(260)
  @Matches(/^[^\\/]+\.txt$/i)
  name!: string;

  @IsString()
  @MaxLength(65_536)
  content!: string;
}

export class ImportChoiceScriptDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ChoiceScriptSourceFileDto)
  files!: ChoiceScriptSourceFileDto[];

  @IsOptional()
  @IsBoolean()
  confirmWarnings = false;
}

export class QspSourceMetadataDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(260)
  @Matches(/^[^\\/]+\.(?:qsp|gam|qsps|qsp-txt|txt-qsp|qsrc)$/i)
  name!: string;

  @IsIn(['binary', 'text', 'locations'])
  format!: 'binary' | 'text' | 'locations';
}

export class QspImportQueryDto extends QspSourceMetadataDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  confirmWarnings = false;

  @IsOptional()
  @IsUUID('4')
  progressId?: string;
}

export class QspSourceFileDto extends QspSourceMetadataDto {
  @IsString()
  @IsNotEmpty()
  @IsBase64()
  @MaxLength(200_000)
  contentBase64!: string;
}

export class ImportQspDto {
  @IsObject()
  @ValidateNested()
  @Type(() => QspSourceFileDto)
  file!: QspSourceFileDto;

  @IsOptional()
  @IsBoolean()
  confirmWarnings = false;

  @IsOptional()
  @IsUUID('4')
  progressId?: string;
}

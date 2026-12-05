import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ReferralUrgency } from '../../auth/user-role.enum';

export class CreateReferralDto {
  @IsInt()
  patientId: number;

  @IsOptional()
  @IsInt()
  consultationId?: number;

  /** Structured facility from the discovery directory. Either this or facilityName is required. */
  @IsOptional()
  @IsInt()
  destinationFacilityId?: number;

  /** Free-text destination retained for referrals outside the directory / legacy clients. */
  @IsOptional()
  @IsString()
  @MaxLength(160)
  facilityName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  facilityType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  sourceFacilityName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  specialty?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  clinicalSummary?: string;

  @IsEnum(ReferralUrgency)
  urgency: ReferralUrgency;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  requestedServices?: string[];

  @IsOptional()
  @IsBoolean()
  transportRequired?: boolean;
}

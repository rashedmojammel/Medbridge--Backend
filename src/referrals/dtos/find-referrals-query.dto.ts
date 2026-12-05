import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ReferralStatus, ReferralUrgency } from '../../auth/user-role.enum';

export class FindReferralsQueryDto {
  /** Single status or comma-separated list, e.g. "SENT,UNDER_REVIEW". */
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsEnum(ReferralUrgency)
  urgency?: ReferralUrgency;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  destinationFacilityId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  patientId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}

export class ReferralIdParamDto {
  @Type(() => Number)
  @IsInt()
  id: number;
}

/** Kept for backwards compatibility with the previous referral screen. */
export class UpdateReferralDto {
  @IsOptional()
  @IsEnum(ReferralStatus)
  status?: ReferralStatus;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  outcome?: string;
}

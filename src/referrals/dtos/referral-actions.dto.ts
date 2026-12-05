import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ReferralOutcomeCategory } from '../../auth/user-role.enum';

export class ReferralNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class AcceptReferralDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assignedClinicianId?: number;

  @IsOptional()
  @IsDateString()
  expectedArrivalAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  arrivalInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class RejectReferralDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class MarkArrivedDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  handoverNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class UnderCareDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assignedClinicianId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CompleteReferralDto {
  @IsEnum(ReferralOutcomeCategory)
  category: ReferralOutcomeCategory;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  clinicalSummary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  followUpRecommendation?: string;

  @IsOptional()
  @IsBoolean()
  furtherReferralRequired?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  receivingClinicianId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;
}

export class CancelReferralDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

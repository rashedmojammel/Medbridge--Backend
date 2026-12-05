import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { TransportPriority, TransportStatus, TransportType } from '../../auth/user-role.enum';

export class CreateTransportRequestDto {
  @Type(() => Number)
  @IsInt()
  referralId: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  pickupLocation: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  pickupArea?: string;

  @IsOptional()
  @IsEnum(TransportPriority)
  priority?: TransportPriority;

  @IsOptional()
  @IsEnum(TransportType)
  transportType?: TransportType;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specialInstructions?: string;
}

export class FindTransportsQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsEnum(TransportPriority)
  priority?: TransportPriority;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;

  @IsOptional()
  @IsString()
  mine?: string;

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

export class AssignTransportDto {
  @Type(() => Number)
  @IsInt()
  coordinatorId: number;
}

export class TransportNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class RejectTransportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class CancelTransportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class FindTransportStatusDto {
  @IsOptional()
  @IsEnum(TransportStatus)
  status?: TransportStatus;
}

import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '../auth/jwtGuard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles/roles.guard';
import { UserRole } from '../auth/user-role.enum';
import { ReferralsService } from './referrals.service';
import { CreateReferralDto } from './dtos/create-referral.dto';
import { FindReferralsQueryDto, UpdateReferralDto } from './dtos/find-referrals-query.dto';
import {
  AcceptReferralDto,
  CancelReferralDto,
  CompleteReferralDto,
  MarkArrivedDto,
  ReferralNoteDto,
  RejectReferralDto,
  UnderCareDto,
} from './dtos/referral-actions.dto';

const ALL_ROLES = [
  UserRole.ADMIN,
  UserRole.DOCTOR,
  UserRole.CHW,
  UserRole.PATIENT,
  UserRole.FACILITY_COORDINATOR,
  UserRole.TRANSPORT_COORDINATOR,
];

@ApiTags('Referrals')
@ApiBearerAuth('access-token')
@Controller('referrals')
@UseGuards(JwtGuard, RolesGuard)
export class ReferralsController {
  constructor(private readonly referralsService: ReferralsService) {}

  /** A doctor or CHW decides remote care is not enough. */
  @Post()
  @Roles(UserRole.DOCTOR, UserRole.CHW)
  create(@Body() dto: CreateReferralDto, @Req() req: any) {
    return this.referralsService.create(dto, req.user);
  }

  @Get()
  @Roles(...ALL_ROLES)
  findAll(@Req() req: any, @Query() query: FindReferralsQueryDto) {
    return this.referralsService.findAllFor(req.user, query);
  }

  @Get('patient/:patientId')
  @Roles(
    UserRole.DOCTOR,
    UserRole.CHW,
    UserRole.PATIENT,
    UserRole.ADMIN,
    UserRole.FACILITY_COORDINATOR,
  )
  findForPatient(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Req() req: any,
  ) {
    return this.referralsService.findForPatient(patientId, req.user);
  }

  @Get(':id')
  @Roles(...ALL_ROLES)
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.referralsService.findOne(id, req.user);
  }

  /** Kept for older clients: status/outcome update. */
  @Patch(':id')
  @Roles(
    UserRole.DOCTOR,
    UserRole.CHW,
    UserRole.ADMIN,
    UserRole.FACILITY_COORDINATOR,
  )
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReferralDto,
    @Req() req: any,
  ) {
    return this.referralsService.update(id, dto, req.user);
  }

  @Patch(':id/review')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReferralNoteDto,
    @Req() req: any,
  ) {
    return this.referralsService.review(id, dto, req.user);
  }

  @Patch(':id/accept')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  accept(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AcceptReferralDto,
    @Req() req: any,
  ) {
    return this.referralsService.accept(id, dto, req.user);
  }

  @Patch(':id/reject')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectReferralDto,
    @Req() req: any,
  ) {
    return this.referralsService.reject(id, dto, req.user);
  }

  @Patch(':id/arrive')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  arrive(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MarkArrivedDto,
    @Req() req: any,
  ) {
    return this.referralsService.markArrived(id, dto, req.user);
  }

  @Patch(':id/under-care')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  underCare(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UnderCareDto,
    @Req() req: any,
  ) {
    return this.referralsService.underCare(id, dto, req.user);
  }

  @Patch(':id/complete')
  @Roles(UserRole.FACILITY_COORDINATOR, UserRole.ADMIN)
  complete(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CompleteReferralDto,
    @Req() req: any,
  ) {
    return this.referralsService.complete(id, dto, req.user);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.DOCTOR, UserRole.CHW, UserRole.ADMIN)
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelReferralDto,
    @Req() req: any,
  ) {
    return this.referralsService.cancel(id, dto, req.user);
  }
}

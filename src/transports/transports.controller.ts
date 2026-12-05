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
import { TransportsService } from './transports.service';
import {
  AssignTransportDto,
  CancelTransportDto,
  CreateTransportRequestDto,
  FindTransportsQueryDto,
  RejectTransportDto,
} from './dtos/transport.dto';

@ApiTags('Transport')
@ApiBearerAuth('access-token')
@Controller('transports')
@UseGuards(JwtGuard, RolesGuard)
export class TransportsController {
  constructor(private readonly transportsService: TransportsService) {}

  @Get()
  findAll(@Req() req: any, @Query() query: FindTransportsQueryDto) {
    return this.transportsService.findAllFor(req.user, query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.findOne(id, req.user);
  }

  @Post()
  @Roles(UserRole.DOCTOR, UserRole.CHW, UserRole.ADMIN)
  create(@Body() dto: CreateTransportRequestDto, @Req() req: any) {
    return this.transportsService.create(dto, req.user);
  }

  @Patch(':id/assign')
  @Roles(UserRole.ADMIN)
  assign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignTransportDto,
    @Req() req: any,
  ) {
    return this.transportsService.assign(id, dto, req.user);
  }

  @Patch(':id/accept')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  accept(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.accept(id, req.user);
  }

  @Patch(':id/reject')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectTransportDto,
    @Req() req: any,
  ) {
    return this.transportsService.reject(id, dto, req.user);
  }

  @Patch(':id/pickup')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  pickup(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.markPickup(id, req.user);
  }

  @Patch(':id/in-transit')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  inTransit(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.markInTransit(id, req.user);
  }

  @Patch(':id/arrived')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  arrived(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.markArrived(id, req.user);
  }

  @Patch(':id/complete')
  @Roles(UserRole.TRANSPORT_COORDINATOR, UserRole.ADMIN)
  complete(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.transportsService.complete(id, req.user);
  }

  @Patch(':id/cancel')
  @Roles(
    UserRole.TRANSPORT_COORDINATOR,
    UserRole.DOCTOR,
    UserRole.CHW,
    UserRole.ADMIN,
  )
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelTransportDto,
    @Req() req: any,
  ) {
    return this.transportsService.cancel(id, dto, req.user);
  }
}

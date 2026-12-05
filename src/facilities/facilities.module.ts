import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Facilities } from './facilities.entity';
import { FacilityServices } from './facility-services.entity';
import { FacilitiesController } from './facilities.controller';
import { FacilitiesService } from './facilities.service';

@Module({
  imports: [TypeOrmModule.forFeature([Facilities, FacilityServices])],
  controllers: [FacilitiesController],
  providers: [FacilitiesService],
  exports: [FacilitiesService, TypeOrmModule],
})
export class FacilitiesModule {}

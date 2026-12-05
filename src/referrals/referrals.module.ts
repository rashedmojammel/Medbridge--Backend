import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Facilities } from '../facilities/facilities.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { Patients } from '../patients/patients.entity';
import { TransportRequests } from '../transports/transport-requests.entity';
import { TransportsModule } from '../transports/transports.module';
import { Users } from '../users/users.entity';
import { ReferralAttachments } from './referral-attachments.entity';
import { ReferralOutcomes } from './referral-outcomes.entity';
import { ReferralStatusHistory } from './referral-status-history.entity';
import { Referrals } from './referrals.entity';
import { ReferralsController } from './referrals.controller';
import { ReferralsService } from './referrals.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Referrals,
      Patients,
      Users,
      Facilities,
      TransportRequests,
      ReferralStatusHistory,
      ReferralOutcomes,
      ReferralAttachments,
    ]),
    NotificationsModule,
    TransportsModule,
  ],
  controllers: [ReferralsController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
